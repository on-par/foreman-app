// The integration step exports these from the core barrel. Then this file goes
// and its importers use "@foreman-app/core".
// eslint-disable-next-line import-x/no-relative-packages -- the core barrel does not export actions yet
export type * from "../../../core/src/actions";
