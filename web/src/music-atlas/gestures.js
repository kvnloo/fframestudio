// Touch feel & multisensory LRA haptics: re-exported directly from canonical radial-atlas ui/gestures.js
// (upgrading Sound Atlas to S25 Ultra 15-intent LRA haptics, velocity scaling, priority preemption,
// habituation guard, auto-ducked micro-foley, and native Android/iOS bridges).
export {
  HOLD,
  SLOP,
  FORCE,
  haptic,
  pressRing,
  pressable,
  setSoundFeel,
  getSoundFeel,
  setHapticAudioGuard,
  stickySnap,
} from "./engine/ui/gestures.js";
