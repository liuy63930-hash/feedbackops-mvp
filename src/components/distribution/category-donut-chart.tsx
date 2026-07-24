"use client";

import * as echarts from "echarts";
import { useEffect, useRef, useState } from "react";
import type { DistributionCategoryStat } from "@/data/queries/distribution-query";

export function CategoryDonutChart({
  data,
  total,
}: {
  data: DistributionCategoryStat[];
  total: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const [hiddenNames, setHiddenNames] = useState<Set<string>>(() => new Set());
  const [hoveredName, setHoveredName] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const chart = echarts.init(containerRef.current);
    chartRef.current = chart;

    chart.on("mouseover", (params) => {
      if (params.seriesType === "pie" && typeof params.name === "string") {
        setHoveredName(params.name);
      }
    });
    chart.on("mouseout", () => setHoveredName(null));

    const resizeObserver = new ResizeObserver(() => chart.resize());
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const visibleData = data.filter((item) => !hiddenNames.has(item.name));

    chart.setOption(
      {
        animationDuration: 650,
        color: visibleData.map((item) => item.color),
        tooltip: {
          trigger: "item",
          backgroundColor: "rgba(15, 23, 42, 0.94)",
          borderWidth: 0,
          padding: [10, 12],
          textStyle: { color: "#ffffff", fontSize: 12 },
          formatter: (params: { name?: string }) => {
            const name = String(params.name ?? "");
            const datum = data.find((item) => item.name === name);
            if (!datum) return name;
            return `${datum.name}<br/>数量：${datum.value}<br/>占比：${datum.percentage}%`;
          },
        },
        graphic: [
          {
            type: "text",
            left: "center",
            top: "43%",
            style: {
              text: total.toLocaleString("zh-CN"),
              textAlign: "center",
              fill: "#172033",
              fontSize: 24,
              fontWeight: 700,
            },
          },
          {
            type: "text",
            left: "center",
            top: "53%",
            style: {
              text: "已分析总数",
              textAlign: "center",
              fill: "#64748b",
              fontSize: 13,
              fontWeight: 500,
            },
          },
        ],
        series: [
          {
            name: "问题类型",
            type: "pie",
            radius: ["57%", "76%"],
            center: ["50%", "50%"],
            avoidLabelOverlap: true,
            padAngle: 2,
            itemStyle: { borderRadius: 7, borderColor: "#ffffff", borderWidth: 2 },
            label: { show: false },
            emphasis: {
              scale: true,
              scaleSize: 7,
              itemStyle: { shadowBlur: 14, shadowColor: "rgba(37, 99, 235, 0.22)" },
            },
            data: visibleData.map((item) => ({ name: item.name, value: item.value })),
          },
        ],
      },
      true,
    );
  }, [data, hiddenNames, total]);

  function toggleCategory(name: string) {
    setHiddenNames((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
    setHoveredName(null);
  }

  function highlightCategory(name: string) {
    if (hiddenNames.has(name)) return;
    setHoveredName(name);
    chartRef.current?.dispatchAction({ type: "highlight", seriesIndex: 0, name });
  }

  function clearHighlight(name: string) {
    setHoveredName(null);
    chartRef.current?.dispatchAction({ type: "downplay", seriesIndex: 0, name });
  }

  return (
    <div className="flex h-full flex-col">
      <h2 className="text-lg font-semibold text-slate-950">问题类型分布</h2>
      <div className="mt-4 grid flex-1 items-center gap-3 sm:grid-cols-[1.08fr_0.92fr]">
        <div ref={containerRef} className="h-[320px] min-w-0" aria-label="问题类型分布环形图" />

        <ul className="space-y-2.5">
          {data.map((item) => {
            const hidden = hiddenNames.has(item.name);
            const active = hoveredName === item.name;

            return (
              <li key={item.name}>
                <button
                  type="button"
                  onClick={() => toggleCategory(item.name)}
                  onMouseEnter={() => highlightCategory(item.name)}
                  onMouseLeave={() => clearHighlight(item.name)}
                  className={`flex w-full items-start gap-3 rounded-lg px-2 py-1.5 text-left transition ${
                    active ? "bg-blue-50 ring-1 ring-inset ring-blue-100" : "hover:bg-slate-50"
                  } ${hidden ? "opacity-35" : ""}`}
                  aria-pressed={!hidden}
                >
                  <span
                    className="mt-1 h-3.5 w-3.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>
                    <span className="block text-xs font-semibold leading-5 text-slate-700">
                      {item.name}
                    </span>
                    <span className="block text-xs text-slate-400">
                      {item.percentage}%（{item.value}）
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
