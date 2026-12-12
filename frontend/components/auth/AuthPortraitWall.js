"use client";

import { memo } from "react";
import styles from "./Auth.module.css";

const portraitColumns = [
  ["/auth-portraits/portrait-0.webp", "/auth-portraits/portrait-5.webp"],
  ["/auth-portraits/portrait-1.webp", "/auth-portraits/portrait-4.webp"],
  ["/auth-portraits/portrait-2.webp", "/auth-portraits/portrait-3.webp"],
];

function setSpeed(event, speed) {
  if (event.pointerType === "touch") return;
  event.currentTarget.getAnimations({ subtree: true }).forEach((animation) => {
    animation.updatePlaybackRate(speed);
  });
}

export default memo(function AuthPortraitWall() {
  return (
    <div
      className={styles.portraitRail}
      aria-hidden="true"
      onPointerEnter={(event) => setSpeed(event, 0.3)}
      onPointerLeave={(event) => setSpeed(event, 1)}
    >
      {portraitColumns.map((images) => (
        <div className={styles.portraitColumn} key={images[0]}>
          <div className={styles.portraitTrack}>
            {[0, 1].map((copy) => (
              <div className={styles.portraitGroup} key={copy}>
                {images.map((src) => (
                  <img key={src} src={src} alt="" width={512} height={512} decoding="async" />
                ))}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
});
