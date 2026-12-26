export function create(text: string, options?: { errorCorrectionLevel?: string }): {
  modules: { size: number; get(x: number, y: number): boolean | number }
}
