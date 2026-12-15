/** `.yaml` files are bundled as text (see the `loader` option of the build). */
declare module '*.yaml' {
  const source: string;
  export default source;
}
