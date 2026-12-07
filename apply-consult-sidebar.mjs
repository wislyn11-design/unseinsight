import fs from "node:fs";
const file="app/components/fortune/FortuneSidebar.tsx";
const source=fs.readFileSync(file,"utf8");
if(source.includes('href="/consult/general"')){
  console.log("1:1 상담 메뉴가 이미 있습니다.");
}else{
  const nav=/<nav\b[^>]*aria-label\s*=\s*["']운세 서비스 메뉴["'][^>]*>/g;
  const matches=[...source.matchAll(nav)];
  if(matches.length!==1)throw new Error("운세 서비스 메뉴 위치를 확인할 수 없습니다. FortuneSidebar.tsx를 확인해 주세요.");
  const end=source.indexOf("</nav>",matches[0].index+matches[0][0].length);
  if(end===-1)throw new Error("메뉴 끝을 찾을 수 없습니다.");
  const item=`
          <div style={{containerType:"inline-size"}}>
            <a href="/consult/general" aria-label="1:1 상담 신청" title="1:1 상담 신청"
              className="consultSidebarLink flex h-[72px] items-center gap-4 rounded-[15px] px-5 font-semibold text-[#263149] hover:bg-[#f7f9fc]">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true">
                <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3a2 2 0 0 1-2-2V7a3 3 0 0 1 3-3Z"/><path d="M7 9h10M7 13h7"/>
              </svg>
              <span style={{fontSize:24}}>1:1 상담 신청</span>
            </a>
            <style>{'@container (max-width: 110px){.consultSidebarLink{justify-content:center;padding:0}.consultSidebarLink span{display:none}}'}</style>
          </div>
        `;
  fs.writeFileSync(file,source.slice(0,end)+item+source.slice(end));
  console.log("왼쪽 메뉴에 1:1 상담 신청을 추가했습니다.");
}
