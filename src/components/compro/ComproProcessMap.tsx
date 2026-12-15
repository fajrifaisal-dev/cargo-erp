'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Anchor,
  CheckCircle2,
  FileCheck2,
  MessageSquare,
  Truck,
} from 'lucide-react';
import { DST_PROCESS_STEPS } from '@/lib/compro-data';

interface ComproProcessMapProps {
  basePath?: '' | '/compro';
}

interface MapCityNode {
  slug: string;
  name: string;
  island: 'Kalimantan' | 'Sulawesi';
  x: number;
  y: number;
  cx: number;
  cy: number;
  isBranch?: boolean;
  eta: string;
  labelPos: 'top' | 'bottom' | 'left' | 'right';
}

const SURABAYA_HUB = { x: 372, y: 298 };

const ROUTE_NODES: MapCityNode[] = [
  {
    slug: 'surabaya-banjarmasin',
    name: 'Banjarmasin',
    island: 'Kalimantan',
    x: 411,
    y: 225,
    cx: 394,
    cy: 256,
    isBranch: true,
    eta: '2–3 Hari',
    labelPos: 'left',
  },
  {
    slug: 'surabaya-makassar',
    name: 'Makassar',
    island: 'Sulawesi',
    x: 514,
    y: 252,
    cx: 452,
    cy: 298,
    isBranch: true,
    eta: '3–4 Hari',
    labelPos: 'bottom',
  },
  {
    slug: 'surabaya-pontianak',
    name: 'Pontianak',
    island: 'Kalimantan',
    x: 324,
    y: 181,
    cx: 322,
    cy: 248,
    eta: '4–5 Hari',
    labelPos: 'left',
  },
  {
    slug: 'surabaya-balikpapan',
    name: 'Balikpapan',
    island: 'Kalimantan',
    x: 444,
    y: 190,
    cx: 422,
    cy: 238,
    eta: '4–5 Hari',
    labelPos: 'right',
  },
  {
    slug: 'surabaya-samarinda',
    name: 'Samarinda',
    island: 'Kalimantan',
    x: 456,
    y: 167,
    cx: 428,
    cy: 220,
    eta: '5–6 Hari',
    labelPos: 'top',
  },
  {
    slug: 'surabaya-palu',
    name: 'Palu',
    island: 'Sulawesi',
    x: 516,
    y: 181,
    cx: 462,
    cy: 228,
    eta: '5–6 Hari',
    labelPos: 'top',
  },
  {
    slug: 'surabaya-kendari',
    name: 'Kendari',
    island: 'Sulawesi',
    x: 559,
    y: 231,
    cx: 486,
    cy: 294,
    eta: '5–7 Hari',
    labelPos: 'right',
  },
  {
    slug: 'surabaya-manado',
    name: 'Manado',
    island: 'Sulawesi',
    x: 605,
    y: 131,
    cx: 504,
    cy: 192,
    eta: '6–7 Hari',
    labelPos: 'top',
  },
];

const STEP_ICONS = [MessageSquare, Truck, FileCheck2, CheckCircle2] as const;

export function ComproProcessMap({
  basePath = '/compro',
}: ComproProcessMapProps) {
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const activeNode = ROUTE_NODES.find((n) => n.slug === hoveredSlug) || null;

  return (
    <div className="space-y-8">
      {/* Inline Keyframes for Smooth Sea-Route Dash Animation */}
      <style jsx>{`
        @keyframes dstRouteFlow {
          from {
            stroke-dashoffset: 36;
          }
          to {
            stroke-dashoffset: 0;
          }
        }
        @keyframes dstSpineFlow {
          from {
            stroke-dashoffset: 28;
          }
          to {
            stroke-dashoffset: 0;
          }
        }
        .dst-route-arc {
          stroke-dasharray: 6 6;
          animation: dstRouteFlow 1.8s linear infinite;
        }
        .dst-route-arc-fast {
          stroke-dasharray: 7 5;
          animation: dstRouteFlow 1.2s linear infinite;
        }
        .dst-spine-flow {
          stroke-dasharray: 8 6;
          animation: dstSpineFlow 1.6s linear infinite;
        }
      `}</style>

      {/* PART 1: DYNAMIC ZIG-ZAG CURVED FLOW (4 STEPS) */}
      <div className="relative">
        {/* Desktop Dynamic S-Curve SVG Spine Connecting Step 1 -> 2 -> 3 -> 4 -> Map */}
        <svg
          aria-hidden="true"
          viewBox="0 0 200 680"
          preserveAspectRatio="none"
          className="hidden md:block pointer-events-none absolute left-1/2 -translate-x-1/2 top-4 bottom-[-42px] w-44 h-[calc(100%+28px)]"
        >
          {/* Soft Base Curve */}
          <path
            d="M 100 18 C 46 80, 46 130, 100 180 C 154 230, 154 285, 100 340 C 46 395, 46 450, 100 505 C 148 555, 122 615, 100 676"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Animated Navy/Red Dashed Flow */}
          <path
            d="M 100 18 C 46 80, 46 130, 100 180 C 154 230, 154 285, 100 340 C 46 395, 46 450, 100 505 C 148 555, 122 615, 100 676"
            fill="none"
            stroke="#0B2C6F"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="dst-spine-flow opacity-70"
          />
        </svg>

        {/* Mobile Left Vertical Flow Line */}
        <div
          aria-hidden="true"
          className="md:hidden absolute left-5 top-4 bottom-0 w-0.5 bg-gradient-to-b from-[#0B2C6F] via-[#DC2626] to-[#EAB308]"
        />

        <div className="space-y-6 md:space-y-5 relative z-10">
          {DST_PROCESS_STEPS.map((st, idx) => {
            const isLeft = idx % 2 === 0;
            const StepIcon = STEP_ICONS[idx] || CheckCircle2;
            return (
              <div
                key={st.step}
                className="relative grid grid-cols-1 md:grid-cols-2 items-center"
              >
                {/* Center / Left Step Node Badge */}
                <div
                  aria-hidden="true"
                  className="absolute left-5 md:left-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-[#0B2C6F] text-[#FBBF24] ring-4 ring-white border-2 border-[#DC2626] shadow-md flex items-center justify-center z-20"
                >
                  <StepIcon className="w-4 h-4" />
                </div>

                <div
                  className={`pl-14 md:pl-0 ${
                    isLeft
                      ? 'md:pr-14 md:text-right'
                      : 'md:col-start-2 md:pl-14 md:text-left'
                  }`}
                >
                  <div className="group p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/90 hover:border-[#0B2C6F]/50 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 space-y-1.5">
                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-extrabold font-mono text-[#DC2626] ${
                        isLeft ? 'md:flex-row-reverse' : ''
                      }`}
                    >
                      <span>TAHAP {st.step}</span>
                      <span className="w-5 h-0.5 rounded-full bg-[#EAB308]" />
                    </div>
                    <h3 className="text-base sm:text-lg font-extrabold text-[#0B2C6F]">
                      {st.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {st.desc}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PART 2: NUSANTARA SPREADING SEA-ROUTE MAP (CONNECTED DIRECTLY BELOW STEP 04) */}
      <div className="relative pt-4">
        <div className="rounded-3xl bg-gradient-to-b from-[#F4F8FD] via-white to-[#F8FAFC] border border-slate-200/90 shadow-md shadow-blue-950/5 overflow-hidden">
          <div className="h-1 w-full bg-gradient-to-r from-[#0B2C6F] via-[#DC2626] to-[#EAB308]" />

          <div className="px-5 sm:px-8 pt-6 pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#C59638]">
                <Anchor className="w-3.5 h-3.5 text-[#0B2C6F]" />
                <span>Jaringan Pelayaran PT. DST</span>
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-[#0B2C6F] mt-0.5">
                Berangkat dari Surabaya, Menyebar ke Kalimantan &amp; Sulawesi
              </h3>
            </div>

            {/* Dynamic Active Route Info Pill */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 shadow-xs text-xs font-semibold text-slate-700 self-start sm:self-auto">
              <span className="w-2 h-2 rounded-full bg-[#DC2626] animate-pulse" />
              {activeNode ? (
                <span>
                  <strong className="text-[#0B2C6F]">
                    Surabaya → {activeNode.name}
                  </strong>{' '}
                  • Est. {activeNode.eta}
                </span>
              ) : (
                <span>Klik titik kota untuk lihat detail rute</span>
              )}
            </div>
          </div>

          {/* Interactive Real Indonesia Map + Spreading Sea Routes */}
          <div className="px-2 sm:px-6 pb-4">
            <svg
              viewBox="0 0 960 400"
              role="img"
              aria-label="Peta Jaringan Pelayaran PT. Duta Sarana Transportasi dari Surabaya ke Kalimantan dan Sulawesi"
              className="w-full h-auto select-none"
            >
              {/* Soft Ocean Dot Grid Backdrop & Blue Map Tint Filter */}
              <defs>
                <pattern
                  id="dst-ocean-dots"
                  width="20"
                  height="20"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="2" cy="2" r="1" fill="#CBD5E1" opacity="0.45" />
                </pattern>
                <filter id="dst-map-blue-tint">
                  <feColorMatrix
                    type="matrix"
                    values="0.72 0 0 0 0.14
                            0 0.80 0 0 0.16
                            0 0 0.96 0 0.22
                            0 0 0 0.55 0"
                  />
                </filter>
              </defs>
              <rect
                x="0"
                y="0"
                width="960"
                height="400"
                fill="url(#dst-ocean-dots)"
                rx="16"
              />

              {/* Subtle Decorative Orbit Loop Around Nusantara */}
              <path
                d="M 480 0 C 480 34, 340 44, 210 66 C 60 92, 52 245, 200 326 C 340 398, 635 376, 800 318 C 915 278, 920 155, 780 105 C 670 66, 560 46, 480 28"
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="1.25"
                strokeDasharray="4 5"
                opacity="0.75"
              />

              {/* REAL INDONESIA ARCHIPELAGO SILHOUETTE PNG */}
              <image
                href="/images/compro/indonesia-map.png"
                x="0"
                y="-180"
                width="960"
                height="768"
                preserveAspectRatio="none"
                filter="url(#dst-map-blue-tint)"
              />

              {/* SPREADING ANIMATED SEA-ROUTE ARCS FROM SURABAYA */}
              {ROUTE_NODES.map((node) => {
                const isHovered = hoveredSlug === node.slug;
                const d = `M ${SURABAYA_HUB.x} ${SURABAYA_HUB.y} Q ${node.cx} ${node.cy} ${node.x} ${node.y}`;
                return (
                  <g key={`arc-${node.slug}`}>
                    {/* Soft Underlay */}
                    <path
                      d={d}
                      fill="none"
                      stroke={node.isBranch ? '#FCA5A5' : '#93C5FD'}
                      strokeWidth={isHovered ? 3.5 : node.isBranch ? 2.4 : 1.6}
                      opacity={isHovered ? 0.9 : 0.45}
                    />
                    {/* Animated Flowing Dashed Line */}
                    <path
                      d={d}
                      fill="none"
                      stroke={
                        isHovered || node.isBranch ? '#DC2626' : '#0B2C6F'
                      }
                      strokeWidth={isHovered ? 2.8 : node.isBranch ? 2.2 : 1.5}
                      strokeLinecap="round"
                      className={
                        node.isBranch || isHovered
                          ? 'dst-route-arc-fast'
                          : 'dst-route-arc'
                      }
                    />
                  </g>
                );
              })}

              {/* DESTINATION CITY NODES (Clickable Links to /rute/[slug]) */}
              {ROUTE_NODES.map((node) => {
                const isHovered = hoveredSlug === node.slug;
                const dx =
                  node.labelPos === 'left'
                    ? -10
                    : node.labelPos === 'right'
                    ? 10
                    : 0;
                const dy =
                  node.labelPos === 'top'
                    ? -11
                    : node.labelPos === 'bottom'
                    ? 17
                    : 4;
                const anchor =
                  node.labelPos === 'left'
                    ? 'end'
                    : node.labelPos === 'right'
                    ? 'start'
                    : 'middle';

                return (
                  <Link
                    key={node.slug}
                    href={`${basePath}/rute/${node.slug}`}
                    onMouseEnter={() => setHoveredSlug(node.slug)}
                    onMouseLeave={() => setHoveredSlug(null)}
                    className="cursor-pointer"
                  >
                    <g>
                      {node.isBranch && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={isHovered ? 12 : 9}
                          fill="#DC2626"
                          opacity="0.18"
                        />
                      )}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isHovered ? 6.5 : node.isBranch ? 5.5 : 4.2}
                        fill={node.isBranch || isHovered ? '#DC2626' : '#0B2C6F'}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <text
                        x={node.x + dx}
                        y={node.y + dy}
                        textAnchor={anchor}
                        className={`text-[11px] font-bold transition-colors ${
                          node.isBranch || isHovered
                            ? 'fill-[#0B2C6F]'
                            : 'fill-slate-600'
                        }`}
                      >
                        {node.name}
                      </text>
                    </g>
                  </Link>
                );
              })}

              {/* SURABAYA HQ HUB PIN (Center Origin) */}
              <g>
                <circle
                  cx={SURABAYA_HUB.x}
                  cy={SURABAYA_HUB.y}
                  r="15"
                  fill="#DC2626"
                  opacity="0.16"
                />
                <circle
                  cx={SURABAYA_HUB.x}
                  cy={SURABAYA_HUB.y}
                  r="8"
                  fill="#DC2626"
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
                <circle
                  cx={SURABAYA_HUB.x}
                  cy={SURABAYA_HUB.y}
                  r="2.5"
                  fill="#FBBF24"
                />
                <text
                  x={SURABAYA_HUB.x}
                  y={SURABAYA_HUB.y + 24}
                  textAnchor="middle"
                  className="text-[12px] font-extrabold fill-[#DC2626]"
                >
                  SURABAYA (PUSAT)
                </text>
              </g>
            </svg>
          </div>

          {/* Map Legend Bar */}
          <div className="px-5 sm:px-8 py-3.5 bg-slate-50/90 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                <span className="w-3 h-3 rounded-full bg-[#DC2626] ring-2 ring-red-200" />
                <span>Kantor Pusat &amp; Cabang Resmi (Surabaya, Makassar, Banjarmasin)</span>
              </span>
              <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0B2C6F]" />
                <span>Rute Tujuan Rutin Kalimantan &amp; Sulawesi</span>
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[#0B2C6F]">
              Kapal Cepat Ro-Ro &amp; Kontainer
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
