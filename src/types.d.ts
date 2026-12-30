declare module 'upng-js' {
  type Png = { width: number; height: number };
  const UPNG: {
    decode(file: ArrayBuffer): Png;
    toRGBA8(png: Png): ArrayBuffer[];
    encode(frames: ArrayBuffer[], width: number, height: number, colors: number): ArrayBuffer;
  };
  export default UPNG;
}
