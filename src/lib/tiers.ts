import cheetahImg from "@/assets/chibi-cheetah.png";
import foxImg from "@/assets/chibi-fox.png";
import bunnyImg from "@/assets/chibi-bunny.png";
import buffaloImg from "@/assets/chibi-buffalo.png";

export type TierKey = "cheetah" | "fox" | "bunny" | "buffalo" | "mystery";

export type Tier = {
  key: TierKey;
  img: string | null;
  name: string;
  tagline: string;
  personality: string;
  color: string;     // text/badge accent
  bg: string;        // pastel pill bg
  ring: string;      // border colour
};

export const TIERS: Record<TierKey, Tier> = {
  cheetah: {
    key: "cheetah",
    img: cheetahImg,
    name: "Top Predator",
    tagline: "TOP PREDATOR 🔥",
    personality: "Insane value — every dollar earns you back many. Pounce on it!",
    color: "#B8860B",
    bg: "#FFF4D6",
    ring: "#FFD166",
  },
  fox: {
    key: "fox",
    img: foxImg,
    name: "Smart Value",
    tagline: "Smart Value 🦊",
    personality: "Clever pick — solid earnings vs. cost. A sly, smart move.",
    color: "#D04A2D",
    bg: "#FFE2D8",
    ring: "#FF9A5C",
  },
  bunny: {
    key: "bunny",
    img: bunnyImg,
    name: "Rising Star",
    tagline: "Rising Star ⭐",
    personality: "Decent value — small but mighty. Worth a serious look.",
    color: "#6E55C7",
    bg: "#EDE6FF",
    ring: "#C9B8FF",
  },
  buffalo: {
    key: "buffalo",
    img: buffaloImg,
    name: "Take It Slow",
    tagline: "Take It Slow… 😬",
    personality: "Cost outweighs payoff. Make sure non-financial reasons justify it.",
    color: "#3D6A8C",
    bg: "#DDEBF6",
    ring: "#8FB8D4",
  },
  mystery: {
    key: "mystery",
    img: null,
    name: "Mystery",
    tagline: "Need More Intel 🐾",
    personality: "Not enough public outcome data to score this one yet.",
    color: "#666",
    bg: "#F1F2F4",
    ring: "#BBBBBB",
  },
};

export function tierFromRatio(ratio?: number): Tier {
  if (!ratio || ratio <= 0) return TIERS.mystery;
  if (ratio >= 4) return TIERS.cheetah;
  if (ratio >= 2.5) return TIERS.fox;
  if (ratio >= 1.5) return TIERS.bunny;
  return TIERS.buffalo;
}
