import { scanQr } from './qr';

interface Detector { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]>; }
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats?(): Promise<string[]> };

/** Reads QR codes from the camera, with the built-in detector where there is one and our own elsewhere. */
export class Scanner {
  private stream: MediaStream | null = null;
  private live = true;

  async start(video: HTMLVideoElement, found: (text: string) => boolean): Promise<void> {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } } });
    if (!this.live) { stream.getTracks().forEach((t) => t.stop()); return; }
    this.stream = stream;
    video.srcObject = stream;
    await video.play();
    const Cls = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
    let native: Detector | null = null;
    try { if (Cls && (await Cls.getSupportedFormats?.())?.includes('qr_code')) native = new Cls({ formats: ['qr_code'] }); } catch { /* use our own */ }
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true })!;
    const look = async (): Promise<void> => {
      if (!this.live) return;
      const w = video.videoWidth, h = video.videoHeight, side = Math.min(w, h);
      if (side) {
        const S = canvas.width = canvas.height = Math.min(side, 900);
        c.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, S, S);
        let text: string | null = null;
        try { text = native ? (await native.detect(canvas))[0]?.rawValue ?? null : null; } catch { native = null; }
        text ??= native ? null : scanQr(c.getImageData(0, 0, S, S).data, S, S);
        if (this.live && text && found(text)) { this.stop(); return; }
      }
      setTimeout(() => void look(), 120);
    };
    void look();
  }
  stop(): void { this.live = false; this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; }
}
