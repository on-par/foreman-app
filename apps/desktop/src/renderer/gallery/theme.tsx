import {
  AlertIcon,
  CheckIcon,
  GitMergeIcon,
  SparkleFillIcon,
} from "@primer/octicons-react";
import {
  BaseStyles,
  Button,
  CounterLabel,
  Heading,
  Label,
  Link,
  Stack,
  Text,
  TextInput,
} from "@primer/react";
import { ThemeProvider } from "@primer/react/next";
import type { CSSProperties } from "react";

const accentFill: CSSProperties = {
  backgroundColor: "var(--fm-accent)",
  borderColor: "var(--fm-accent)",
  color: "var(--fm-accent-fg)",
};

const accentBadge: CSSProperties = {
  backgroundColor: "var(--fm-accent-wash)",
  borderColor: "var(--fm-accent-border)",
  color: "var(--fm-accent-ink)",
};

const card: CSSProperties = {
  border: "1px solid var(--borderColor-default)",
  borderRadius: "var(--borderRadius-large)",
  padding: "var(--base-size-16)",
};

function Samples() {
  return (
    <Stack>
      <div
        style={{
          backgroundColor: "var(--fm-topbar-bg)",
          color: "var(--fgColor-onEmphasis)",
          padding: "var(--base-size-16)",
        }}
      >
        Top bar
      </div>

      <Stack direction="horizontal" wrap="wrap" align="center">
        <Button
          leadingVisual={<SparkleFillIcon fill="var(--fm-accent-fg)" />}
          style={accentFill}
        >
          Fix
        </Button>
        <Button variant="primary" leadingVisual={GitMergeIcon}>
          Merge
        </Button>
        <Button>Send agent</Button>
        <TextInput aria-label="Filter" placeholder="Filter" />
      </Stack>

      <Stack direction="horizontal" wrap="wrap" align="center">
        <Label style={accentBadge}>Building 6m</Label>
        <Label variant="success">
          <CheckIcon size={12} /> ready to merge
        </Label>
        <Label variant="danger">checks failing</Label>
        <Label variant="attention">1 behind main</Label>
        <CounterLabel>13</CounterLabel>
      </Stack>

      <div style={card}>
        <Heading as="h3" variant="small">
          <AlertIcon /> Card heading
        </Heading>
        <p>
          Body text with <Link href="#/gallery/theme">a link</Link> and{" "}
          <span style={{ color: "var(--fm-accent-ink)" }}>accent text</span>.
        </p>
        <Text size="small" style={{ color: "var(--fgColor-muted)" }}>
          <span style={{ color: "var(--fm-awaiting)" }}>●</span> Awaiting review
        </Text>
      </div>
    </Stack>
  );
}

/** Primer samples and the brand layer, in both color modes side by side. */
export function ThemePage() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
      {(["light", "dark"] as const).map((colorMode) => (
        <ThemeProvider key={colorMode} colorMode={colorMode}>
          <BaseStyles
            style={{
              backgroundColor: "var(--bgColor-default)",
              padding: "var(--base-size-24)",
            }}
          >
            <Heading as="h2" variant="medium">
              {colorMode === "light" ? "Light" : "Dark"}
            </Heading>
            <Samples />
          </BaseStyles>
        </ThemeProvider>
      ))}
    </div>
  );
}
