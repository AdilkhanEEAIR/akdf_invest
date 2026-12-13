"use client";

import { useEffect } from "react";

const LARGE = ["150", "200"];

function labelTables() {
  for (const table of document.querySelectorAll("table")) {
    const headers = [...table.querySelectorAll("thead th")].map(
      (cell) => cell.textContent.trim() || "",
    );
    table.setAttribute("role", "table");
    for (const group of table.querySelectorAll("thead, tbody")) {
      group.setAttribute("role", "rowgroup");
    }
    for (const header of table.querySelectorAll("thead th")) {
      header.setAttribute("role", "columnheader");
    }
    for (const row of table.querySelectorAll("tr")) {
      row.setAttribute("role", "row");
    }
    for (const row of table.querySelectorAll("tbody tr")) {
      [...row.children].forEach((cell, index) => {
        cell.setAttribute("role", cell.tagName === "TH" ? "rowheader" : "cell");
        const label = headers[index];
        if (label) {
          cell.setAttribute("data-label", label);
        }
      });
    }
  }
}

export function LargeTextTables() {
  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (LARGE.includes(root.getAttribute("data-a11y-size") ?? "")) {
          labelTables();
        }
      });
    };
    const observer = new MutationObserver(schedule);
    observer.observe(root, { attributeFilter: ["data-a11y-size"] });
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return null;
}
