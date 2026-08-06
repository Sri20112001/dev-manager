export type SortKey = "name" | "framework" | "group" | "port" | "status";

export const sortOptions: { label: string; value: SortKey }[] = [
  { label: "Name", value: "name" },
  { label: "Framework", value: "framework" },
  { label: "Group", value: "group" },
  { label: "Port", value: "port" },
  { label: "Status", value: "status" },
];
