import { Palette } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Section } from "./section";

export function Appearance() {
  return (
    <Section icon={Palette} title="Appearance" description="Choose your preferred theme">
      <div className="mt-5">
        <ThemeToggle />
      </div>
    </Section>
  );
}
