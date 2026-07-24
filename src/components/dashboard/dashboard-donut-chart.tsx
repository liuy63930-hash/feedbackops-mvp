"use client";

import * as echarts from "echarts";
import { useEffect, useRef } from "react";
import type { DashboardChartDatum } from "./dashboard-workspace";

export function DashboardDonutChart({
  data,
  total,
}: {
  data: DashboardChartDatum[];
  total: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const chart = echarts.init(containerRef.current);
    chart.setOption({
      animationDuration: 550,
      color: data.map((item) => item.color),
      tooltip: {
        trigger: "item",
        formatter: (params: { name?: string }) => {
          const item = data.find((datum) => datum.name === params.name);
          return item ? `${item.name}<br/>${item.value}条（${item.percentage}%）` : "";
        },
      },
      graphic: [
        {
          type: "text",
          left: "center",
          top: "40%",
          style: {
            text: total.toLocaleString("zh-CN"),
            textAlign: "center",
            fill: "#172033",
            fontSize: 22,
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
            fontSize: 11,
          },
        },
      ],
      series: [
        {
          type: "pie",
          radius: ["58%", "78%"],
          center: ["50%", "50%"],
          padAngle: 1,
          label: { show: false },
          itemStyle: { borderColor: "#ffffff", borderWidth: 2, borderRadius: 4 },
          emphasis: { scale: true, scaleSize: 5 },
          data: data.map((item) => ({ name: item.name, value: item.value })),
        },
      ],
    });

    const resizeObserver = new ResizeObserver(() => chart.resize());
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.dispose();
    };
  }, [data, total]);

  return <div ref={containerRef} className="h-[230px] min-w-0" aria-label="问题分布摘要环形图" />;
}
