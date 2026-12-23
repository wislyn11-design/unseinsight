"use client";

import Link from "next/link";
import VipSecretTrigger from "./VipSecretTrigger";

export default function VipBrand() {
  return (
    <div data-unse-brand-home="true" className="flex shrink-0 items-center gap-1.5">
      <Link
        href="/home"
        aria-label="운세인사이트 메인으로"
        className="flex min-h-11 w-[132px] shrink-0 items-center rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 sm:w-[178px] 2xl:w-[216px]"
      >
        <img
          src="/brand/unseinsight-logo.svg"
          width={864}
          height={184}
          alt=""
          className="block h-auto w-full"
        />
      </Link>
      <VipSecretTrigger />
    </div>
  );
}
