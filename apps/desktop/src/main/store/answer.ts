/** The database answers at once. The ports promise, so an error must reject. */
export const answer = <T>(run: () => T): Promise<T> =>
  new Promise((resolve) => {
    resolve(run());
  });
