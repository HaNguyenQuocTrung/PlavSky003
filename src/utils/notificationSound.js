let audioContext;

export function playNotificationChime() {
  if (typeof window === "undefined") return false;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return false;
  try {
    audioContext ||= new AudioContextClass();
    if (audioContext.state !== "running") {
      audioContext.resume().catch(() => {});
      return false;
    }
    const now = audioContext.currentTime;
    [659.25, 880].forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, now + index * 0.13);
      gain.gain.setValueAtTime(0.0001, now + index * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.075, now + index * 0.13 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.13 + 0.34);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now + index * 0.13);
      oscillator.stop(now + index * 0.13 + 0.36);
    });
    return true;
  } catch {
    return false;
  }
}

export function resumeNotificationAudio() {
  if (audioContext?.state === "suspended") audioContext.resume().catch(() => {});
}
