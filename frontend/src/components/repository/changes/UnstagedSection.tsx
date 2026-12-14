import type { Component } from "solid-js";
import {
  WorkingTreeChangesSection,
  type WorkingTreeChangesProps,
} from "./WorkingTreeChangesSection";

export const UnstagedSection: Component<WorkingTreeChangesProps> = (props) => (
  <WorkingTreeChangesSection {...props} staged={false} />
);
