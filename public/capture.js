// AudioWorklet, mono input. The output stays silent to avoid microphone feedback.
class EchoCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.enabled = false;
    this.packet = new DataView(new ArrayBuffer(640 * 2)); // 40 ms at 16 kHz
    this.port.onmessage = ({ data }) => {
      this.enabled = data.enabled;
      this.epoch = data.epoch;
      // Do not carry a partial packet across a mute or a new connection.
      this.count = this.sum = this.filled = 0;
    };
  }

  process([input]) {
    if (!this.enabled || !input?.[0]) return true;
    // Average over each output sample's exact time interval. Keeping the
    // fractional boundary across render blocks also handles 44.1 kHz input.
    const samples = input[0];
    for (let i = 0; i < samples.length; i++) {
      let remaining = 16000;
      while (remaining > 0) {
        const take = Math.min(remaining, sampleRate - this.filled);
        this.sum += samples[i] * take;
        this.filled += take;
        remaining -= take;
        if (this.filled === sampleRate) {
          const value = Math.max(-1, Math.min(1, this.sum / sampleRate));
          this.packet.setInt16(this.count * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
          this.sum = this.filled = 0;
          if (++this.count === 640) {
            const pcm = this.packet.buffer;
            this.port.postMessage({ pcm, epoch: this.epoch }, [pcm]);
            this.packet = new DataView(new ArrayBuffer(640 * 2));
            this.count = 0;
          }
        }
      }
    }
    return true;
  }
}

registerProcessor('echo-capture', EchoCapture);
