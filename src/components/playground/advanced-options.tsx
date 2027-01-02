"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChoiceGroup } from "@/components/ui/choice-group";

/** One technical choice of the advanced area. Choosing reloads that part from the service. */
export function AdvancedChoice({
  legend,
  param,
  value,
  options,
}: {
  legend: string;
  param: string;
  value: string;
  options: { value: string; label: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  return (
    <ChoiceGroup
      legend={legend}
      name={`adv-${param}`}
      value={value}
      options={options}
      onChange={(next) => {
        const query = new URLSearchParams(search.toString());
        query.set(param, next);
        router.replace(`${pathname}?${query.toString()}`, { scroll: false });
      }}
    />
  );
}
