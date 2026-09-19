/* Copyright 2026 Marimo. All rights reserved. */

import type { DataEditorProps, DataEditorRef, GridColumn } from "@glideapps/glide-data-grid";
import { act, render } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GlideDataEditor } from "../glide-data-editor";

let latestProps: DataEditorProps | undefined;
const scrollTo = vi.fn();
const requestAnimationFrameMock = vi.fn<(callback: FrameRequestCallback) => number>();
const cancelAnimationFrameMock = vi.fn();

vi.mock("@/theme/useTheme", () => ({
  useTheme: () => ({ theme: "light" }),
}));

vi.mock("@glideapps/glide-data-grid/dist/index.css", () => ({}));

vi.mock("@glideapps/glide-data-grid", async () => {
  const React = await import("react");

  const DataEditor = React.forwardRef<DataEditorRef, DataEditorProps>(
    (props, ref) => {
      latestProps = props;
      React.useImperativeHandle(ref, () => ({
        appendRow: vi.fn(),
        emit: vi.fn(),
        focus: vi.fn(),
        getBounds: vi.fn(),
        remeasureColumns: vi.fn(),
        scrollTo,
        updateCells: vi.fn(),
      }));
      return <div data-testid="mock-data-editor" />;
    },
  );

  return {
    __esModule: true,
    default: DataEditor,
    DataEditor,
    CompactSelection: {
      empty: () => ({
        add: vi.fn(),
        equals: vi.fn(),
        first: vi.fn(),
        hasAll: vi.fn(),
        hasIndex: vi.fn(),
        last: vi.fn(),
        length: 0,
        offset: vi.fn(),
        remove: vi.fn(),
        some: vi.fn(),
        toArray: () => [],
      }),
    },
    GridCellKind: {
      Boolean: "boolean",
      Number: "number",
      Protected: "protected",
      Text: "text",
      Uri: "uri",
    },
    GridColumnIcon: {
      HeaderBoolean: "HeaderBoolean",
      HeaderNumber: "HeaderNumber",
      HeaderString: "HeaderString",
      ProtectedColumnOverlay: "ProtectedColumnOverlay",
    },
  };
});

function makeProps(rowCount = 100_000) {
  const data = Array.from({ length: rowCount }, (_, row) => ({
    id: row,
    description:
      row % 2 === 0
        ? "short"
        : "A very long wrapped value that should expand row height during resize and stay anchored near the same deep viewport row.",
  }));

  return {
    columnFields: new Map([
      ["id", "integer"],
      ["description", "string"],
    ]),
    data,
    editableColumns: "all" as const,
    edits: [],
    onAddColumn: vi.fn(),
    onAddEdits: vi.fn(),
    onAddRows: vi.fn(),
    onDeleteColumn: vi.fn(),
    onDeleteRows: vi.fn(),
    onRenameColumn: vi.fn(),
    setColumnFields: vi.fn(),
    setData: vi.fn(),
    wrappedColumns: ["description"],
    wrappedRowHeightStrategy: "approxIncrementalRough" as const,
  };
}

describe("GlideDataEditor rough wrap sizing", () => {
  beforeEach(() => {
    latestProps = undefined;
    scrollTo.mockReset();
    requestAnimationFrameMock.mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    cancelAnimationFrameMock.mockReset();
    vi.stubGlobal("requestAnimationFrame", requestAnimationFrameMock);
    vi.stubGlobal("cancelAnimationFrame", cancelAnimationFrameMock);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("only changes the sampled window during active resize and restores the top row", () => {
    render(<GlideDataEditor {...makeProps()} />);

    act(() => {
      latestProps?.onVisibleRegionChanged?.(
        { x: 0, y: 80_000, width: 2, height: 10 },
        0,
        0,
        {},
      );
      latestProps?.onColumnResize?.(
        { title: "description" } as GridColumn,
        120,
      );
    });

    expect(latestProps?.rowHeight?.(79_979)).toBe(34);
    expect(latestProps?.rowHeight?.(79_980)).toBeGreaterThan(34);
    expect(latestProps?.rowHeight?.(80_029)).toBeGreaterThan(34);
    expect(latestProps?.rowHeight?.(80_030)).toBe(34);
    expect(scrollTo).toHaveBeenCalledWith(
      0,
      80_000,
      "vertical",
      0,
      0,
      { vAlign: "start" },
    );
  });

  it("applies the sampled height to all rows after resize settles and keeps trailing row height fixed", () => {
    const props = makeProps();
    render(<GlideDataEditor {...props} />);

    act(() => {
      latestProps?.onVisibleRegionChanged?.(
        { x: 0, y: 90_000, width: 2, height: 8 },
        0,
        0,
        {},
      );
      latestProps?.onColumnResize?.(
        { title: "description" } as GridColumn,
        110,
      );
      vi.advanceTimersByTime(121);
    });

    expect(latestProps?.rowHeight?.(0)).toBeGreaterThan(34);
    expect(latestProps?.rowHeight?.(90_000)).toBeGreaterThan(34);
    expect(latestProps?.rowHeight?.(props.data.length)).toBe(34);
    expect(scrollTo).toHaveBeenLastCalledWith(
      0,
      90_000,
      "vertical",
      0,
      0,
      { vAlign: "start" },
    );
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });
});
