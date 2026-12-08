// Adapted from DevClub UI access-request (https://ui.devclubxnst.com).
export function createAccessRequestState(requests) {
    return {
        entries: Array.from(new Map(requests.map((person) => [person.id, person])).values()).map((person) => ({ person, phase: "idle" })),
        settledIds: [],
        approved: 0,
        declined: 0,
    };
}
export function accessRequestReducer(state, event) {
    if (event.type === "sync") {
        const incoming = new Map(event.requests.map((person) => [person.id, person]));
        const present = new Set(state.entries.map((entry) => entry.person.id));
        const entries = state.entries.map((entry) => {
            const person = incoming.get(entry.person.id);
            if (person)
                return entry.phase === "removing"
                    ? { person, phase: "idle" }
                    : { ...entry, person };
            return entry.phase === "decided"
                ? entry
                : { ...entry, phase: "removing", error: undefined };
        });
        for (const person of incoming.values()) {
            if (!present.has(person.id) && !state.settledIds.includes(person.id))
                entries.push({ person, phase: "idle" });
        }
        return {
            ...state,
            entries,
            settledIds: state.settledIds.filter((id) => incoming.has(id)),
        };
    }
    const entry = state.entries.find((item) => item.person.id === event.id);
    if (!entry)
        return state;
    let next;
    switch (event.type) {
        case "begin":
            if (entry.phase !== "idle")
                return state;
            next = {
                ...entry,
                phase: "pending",
                decision: event.decision,
                error: undefined,
            };
            break;
        case "resolve":
            if (entry.phase !== "pending" || entry.decision !== event.decision)
                return state;
            next = { ...entry, phase: "decided", error: undefined };
            break;
        case "reject":
            if (entry.phase !== "pending")
                return state;
            next = {
                ...entry,
                phase: "idle",
                decision: undefined,
                error: event.message,
            };
            break;
        case "remove":
            if (entry.phase !== "decided" && entry.phase !== "removing")
                return state;
            return {
                ...state,
                entries: state.entries.filter((item) => item.person.id !== event.id),
                settledIds: entry.phase === "decided"
                    ? [...state.settledIds, event.id]
                    : state.settledIds,
                approved: state.approved +
                    Number(entry.phase === "decided" && entry.decision === "approved"),
                declined: state.declined +
                    Number(entry.phase === "decided" && entry.decision === "declined"),
            };
    }
    return {
        ...state,
        entries: state.entries.map((item) => item.person.id === event.id ? next : item),
    };
}
