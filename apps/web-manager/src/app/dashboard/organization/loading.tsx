"use client";

import UniversalLoadingState from "../../../components/universal-loading-state";

export default function Loading(): React.ReactElement {
  return <UniversalLoadingState size="compact" minHeightClassName="min-h-[42vh]" />;
}