"use client";

import React, { useEffect } from "react";

export default function ManagerLayout({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // 1. html 루트 폰트 크기를 24px (기본 16px의 1.5배)로 조절하여 rem 스케일 전체를 1.5배 확대
    document.documentElement.style.fontSize = "24px";
    return () => {
      document.documentElement.style.fontSize = "";
    };
  }, []);

  return (
    <div className="manager-root w-full min-h-screen">
      {/* 2. Tailwind의 text-[px] 하드코딩된 값들(1.5배 수작업 계산)도 함께 강제 오버라이드 */}
      <style>{`
        .manager-root [class*="text-[10px]"] { font-size: 15px !important; }
        .manager-root [class*="text-[11px]"] { font-size: 16.5px !important; }
        .manager-root [class*="text-[12px]"] { font-size: 18px !important; }
        .manager-root [class*="text-[13px]"] { font-size: 19.5px !important; }
        .manager-root [class*="text-[14px]"] { font-size: 21px !important; }
        .manager-root [class*="text-[15px]"] { font-size: 22.5px !important; }
        .manager-root [class*="text-[16px]"] { font-size: 24px !important; }
        .manager-root [class*="text-[18px]"] { font-size: 27px !important; }
        .manager-root [class*="text-[20px]"] { font-size: 30px !important; }
        .manager-root [class*="text-[24px]"] { font-size: 36px !important; }
        .manager-root [class*="text-[28px]"] { font-size: 42px !important; }
        .manager-root [class*="text-[32px]"] { font-size: 48px !important; }
        .manager-root [class*="text-[36px]"] { font-size: 54px !important; }
        .manager-root [class*="text-[40px]"] { font-size: 60px !important; }
        .manager-root [class*="text-[48px]"] { font-size: 72px !important; }
      `}</style>
      {children}
    </div>
  );
}
