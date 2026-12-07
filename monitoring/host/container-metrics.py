import json
from pathlib import Path
import sys
import time


SERVICES = {f"/peersupport-monitoring-{name}-1": name for name in (
    "blackbox-exporter", "grafana", "loki", "node-exporter", "prometheus",
)}
SERVICES["/peersupport_db"] = "postgres"
METRICS = (
    ("last_seen_seconds", "gauge", "Unix time when the container cgroup was sampled."),
    ("cpu_usage_seconds_total", "counter", "CPU seconds consumed by the container cgroup."),
    ("memory_working_set_bytes", "gauge", "Container memory usage excluding inactive file cache."),
    ("oom_kills_total", "counter", "Processes killed by the OOM killer in the container cgroup."),
)


def read_stats(path):
    return dict(line.split() for line in path.read_text().splitlines())


def collect(docker_containers, cgroups):
    now = int(time.time())
    samples = {}
    for config_path in docker_containers.glob("*/config.v2.json"):
        try:
            config = json.loads(config_path.read_text())
            service = SERVICES.get(config.get("Name"))
            if not service or not config.get("State", {}).get("Running"):
                continue

            group = cgroups / f"docker-{config_path.parent.name}.scope"
            cpu = int(read_stats(group / "cpu.stat")["usage_usec"]) / 1_000_000
            usage = int((group / "memory.current").read_text())
            inactive = int(read_stats(group / "memory.stat")["inactive_file"])
            oom_kills = int(read_stats(group / "memory.events")["oom_kill"])
            samples[service] = (now, cpu, max(0, usage - inactive), oom_kills)
        except FileNotFoundError:
            # Docker may stop or remove a container during collection.
            continue
    return samples


def write_metrics(destination, samples):
    lines = []
    for i, (suffix, kind, help_text) in enumerate(METRICS):
        name = "peersupport_container_" + suffix
        lines.extend((f"# HELP {name} {help_text}", f"# TYPE {name} {kind}"))
        lines.extend(f'{name}{{service="{service}"}} {values[i]}' for service, values in sorted(samples.items()))

    temporary = destination.with_suffix(".tmp")
    temporary.write_text("\n".join(lines) + "\n")
    temporary.chmod(0o644)
    temporary.replace(destination)


if __name__ == "__main__":
    destination = Path(sys.argv[1])
    write_metrics(destination, collect(Path("/var/lib/docker/containers"), Path("/sys/fs/cgroup/system.slice")))
