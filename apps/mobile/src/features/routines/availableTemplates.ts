import { ADMIN_TEMPLATE, type StackTemplate } from "@yatma/core";

/** Show the built-in routine once alongside active workspace templates. */
export function availableTemplates(saved: Iterable<StackTemplate>) {
  return [
    ADMIN_TEMPLATE,
    ...Array.from(saved).filter((item) => item.id !== ADMIN_TEMPLATE.id && !item.archived),
  ];
}
