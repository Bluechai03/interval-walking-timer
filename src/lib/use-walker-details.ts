"use client";

import { useMemo } from "react";
import type { ActivityId } from "./activity";
import { useSetting } from "./settings";
import type { WalkerDetails } from "./walker-details";

// The walker's details for the walk they are in. The age is their own. The Activity is their
// own too, unless they are in a Crew: there the host picks it for everyone, so it is passed in.
export const useWalkerDetails = ({ crewActivity }: { crewActivity?: ActivityId } = {}): WalkerDetails => {
  const [age] = useSetting("age");
  const [ownActivity] = useSetting("activity");
  return useMemo(() => ({ age, activity: crewActivity ?? ownActivity }), [age, crewActivity, ownActivity]);
};
