import { lazy, Suspense, type ComponentType } from "react";

/** Stands in for next/dynamic. */
export default function dynamic<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  const Part = lazy(load) as unknown as ComponentType<P>;
  return function Dynamic(props: P) {
    return <Suspense><Part {...props} /></Suspense>;
  };
}
