"use client";

import * as echarts from "echarts";
import { useEffect, useRef } from "react";
import type { DistributionTrendSeries } from "@/data/queries/distribution-query";

interface TrendTooltipItem {
  axisValue?: string | number;
  marker?: string;
  seriesName?: string;
  value?: string | number | Array<string | number>;
}

export function WeeklyTrendChart({
  dates,
  series,
}: {
  dates: string[];
  series: DistributionTrendSeries[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const chart = echarts.init(containerRef.current);
    chart.setOption({
      animation: true,
      animationDuration: 920,
      animationEasing: "cubicOut",
      color: series.map((item) => item.color),
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: "#cbd5e1", type: "dashed" } },
        backgroundColor: "rgba(15, 23, 42, 0.94)",
        borderWidth: 0,
        padding: [10, 12],
        textStyle: { color: "#ffffff", fontSize: 12 },
        formatter: (params: TrendTooltipItem | TrendTooltipItem[]) => {
          const items = Array.isArray(params) ? params : [params];
          const date = String(items[0]?.axisValue ?? "");
          const rows = items
            .map(
              (item) =>
                `${item.marker ?? ""}${item.seriesName}：${Array.isArray(item.value) ? item.value[1] : item.value}`,
            )
            .join("<br/>");
          return `${date}<br/>${rows}`;
        },
      },
      legend: {
        bottom: 0,
        left: "center",
        itemWidth: 11,
        itemHeight: 7,
        itemGap: 14,
        textStyle: { color: "#64748b", fontSize: 11 },
      },
      grid: { left: 45, right: 20, top: 24, bottom: 82 },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: dates.map((date) => date.slice(5)),
        axisLine: { lineStyle: { color: "#cbd5e1" } },
        axisTick: { show: false },
        axisLabel: { color: "#64748b", fontSize: 11 },
      },
      yAxis: {
        type: "value",
        name: "数量",
        nameTextStyle: { color: "#94a3b8", fontSize: 11, padding: [0, 0, 0, -30] },
        splitLine: { lineStyle: { color: "#e2e8f0" } },
        axisLabel: { color: "#64748b", fontSize: 11 },
      },
      series: series.map((item, index) => ({
        name: item.name,
        type: "line",
        data: item.data,
        smooth: 0.18,
        showSymbol: true,
        symbol: "circle",
        symbolSize: 6,
        lineStyle: { width: 2.5 },
        itemStyle: { borderColor: "#ffffff", borderWidth: 1.5 },
        emphasis: { focus: "series", scale: 1.35 },
        animationDuration: 820 + index * 70,
        animationDelay: index * 75,
      })),
    });

    const resizeObserver = new ResizeObserver(() => chart.resize());
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.dispose();
    };
  }, [dates, series]);

  return (
    <div className="flex h-full flex-col">
      <h2 className="text-lg font-semibold text-slate-950">近7天趋势</h2>
      <div ref={containerRef} className="mt-3 h-[350px] min-w-0 flex-1" aria-label="近7天主要问题类型趋势折线图" />
    </div>
  );
}
