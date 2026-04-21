import confetti from "canvas-confetti";

export function celebrate() {
  const defaults = {
    spread: 70,
    ticks: 80,
    gravity: 0.9,
    decay: 0.94,
    startVelocity: 35,
    colors: ["#FF6B3D", "#FFC93C", "#3DD68C", "#5BA8FF", "#A56CF7"],
  };
  confetti({ ...defaults, particleCount: 60, origin: { x: 0.2, y: 0.7 } });
  confetti({ ...defaults, particleCount: 60, origin: { x: 0.8, y: 0.7 } });
  setTimeout(() => {
    confetti({ ...defaults, particleCount: 80, origin: { x: 0.5, y: 0.6 } });
  }, 180);
}
