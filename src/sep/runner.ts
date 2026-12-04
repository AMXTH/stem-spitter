/** Runtime-agnostic model call, so the same code runs in onnxruntime-web (browser) and onnxruntime-node (tests). */
export type T = { data: Float32Array; dims: number[] };
export type Runner = (feeds: Record<string, T>) => Promise<Record<string, T>>;

/** Minimal shape of an onnxruntime InferenceSession + Tensor constructor (web and node share it). */
export type OrtLike = {
  Tensor: new (type: 'float32', data: Float32Array, dims: number[]) => unknown;
};
export type SessionLike = { run(feeds: Record<string, unknown>): Promise<Record<string, { data: unknown; dims: readonly number[] }>> };

export function runnerFor(ort: OrtLike, session: SessionLike): Runner {
  return async (feeds) => {
    const f: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(feeds)) f[k] = new ort.Tensor('float32', v.data, v.dims);
    const out = await session.run(f);
    const r: Record<string, T> = {};
    for (const [k, v] of Object.entries(out)) r[k] = { data: v.data as Float32Array, dims: [...v.dims] };
    return r;
  };
}
