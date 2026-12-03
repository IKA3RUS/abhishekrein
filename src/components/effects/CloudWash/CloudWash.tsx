import type { ComponentProps } from "react";

import { cn } from "@/lib/cn";

import "./CloudWash.css";

function CloudWash({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("cloud-wash -my-24 py-24", className)} {...props} />
  );
}

export { CloudWash };
