import{j as t}from"./index-CjLce8kt.js";function r({kicker:e,title:n,description:a,aside:o}){return t.jsx("header",{"data-loc":"client/src/components/layout/PageHeader.tsx:15",className:"border-b border-line/70",children:t.jsxs("div",{"data-loc":"client/src/components/layout/PageHeader.tsx:16",className:"container flex flex-col gap-6 py-8 sm:py-10 lg:flex-row lg:items-end lg:justify-between",children:[t.jsxs("div",{"data-loc":"client/src/components/layout/PageHeader.tsx:17",children:[t.jsx("p",{"data-loc":"client/src/components/layout/PageHeader.tsx:18",className:"font-mono text-[9.5px] tracking-[0.24em] text-ink-soft",children:e}),t.jsx("h1",{"data-loc":"client/src/components/layout/PageHeader.tsx:19",className:"mt-3 text-[32px] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[42px]",children:n}),a&&t.jsx("p",{"data-loc":"client/src/components/layout/PageHeader.tsx:20",className:"mt-3 max-w-2xl text-[13px] leading-7 text-ink-soft",children:a})]}),o&&t.jsx("div",{"data-loc":"client/src/components/layout/PageHeader.tsx:22",className:"shrink-0",children:o})]})})}const u={id:"date-shift",nameZh:"日期加減天數（連星期）",nameEn:"Date shift & weekday",category:"date",summary:"以七記憶原生指令計算 Gregorian 日期位移；嚴格驗證整數、有效日期及起終年份，保留七項輸出。",formula:"Gregorian 連續日序＋整數天數差；共用年首公式與有界年／月還原",code:`Fix 0
?→A:?→B:?→C:?→D
A<1⇒Goto 8:A>9999⇒Goto 8
B<1⇒Goto 8:B>12⇒Goto 8:C<1⇒Goto 8
Rnd(A)≠A⇒Goto 8:Rnd(B)≠B⇒Goto 8
Rnd(C)≠C⇒Goto 8:Rnd(D)≠D⇒Goto 8
0→Y
Lbl 0
0→M
4Rnd(A÷4)=A⇒1→M
100Rnd(A÷100)=A⇒0→M
400Rnd(A÷400)=A⇒1→M
Lbl 1
B+Rnd(B÷8-.4)→X
30+2Rnd(X÷2)-X→X
B=2⇒28+M→X
Y=0⇒Goto 2
C>X⇒Goto 3
A◢:B◢:C◢
Y-1-7Rnd((Y-4)÷7)◢
D◢:M◢:366+M-D◢
Goto 9
Lbl 3
C-X→C:B+1→B:Goto 1
Lbl 2
C>X⇒Goto 8
B>2⇒Goto 4
A-1→A:B+12→B
Lbl 4
365A+Rnd(A÷4-.4)-Rnd(A÷100-.499)+Rnd(A÷400-.499)→X
Y>0⇒Goto 5
X+Rnd((153B-457)÷5-.4)+C-306+D→Y
Y<1⇒Goto 8:Y>3652059⇒Goto 8
Rnd(Y÷365.2425+.51)-1→A
Goto 4
Lbl 5
Y≤X⇒Goto 6
A+1→A:Y-X→D:D→C:1→B:Goto 0
Lbl 6
A-1→A:Goto 4
Lbl 8
Norm 1:1÷0
Lbl 9
Norm 1`,inputs:["A, B, C = 起始整數年（1…9999）、月、日（必須是有效日期）","D = 整數天數差（可正、可零、可負；結果年份須為 1…9999）"],outputs:["新日期：年","新日期：月","新日期：日","星期（0=一、1=二、…、6=日）","當年第幾天","閏年標記（1=閏年，0=平年）","全年剩餘日數（包括當日）"],usage:"以 COMP 執行，依次輸入整數年、月、日、天數差；起始及結果年份限 1…9999。不存在的日期、非整數或越界結果報 Math ERROR，不會正常化。七次 ◢ 輸出後按 EXE 完成並重設 Norm 1。",example:{input:"2024-01-01，加 31 天",output:"2024-02-01；星期四（3）；第 32 天；閏年 1；剩 335 天"},notes:["只使用 A/B/C/D/X/Y/M、Fix/Rnd、Lbl/Goto/⇒、算術及 ◢；沒有 Int、E/F、Stop、外部函數或網站擴充。","公元 1…9999 的 proleptic Gregorian 日曆；1900／2100 不閏，2000 閏。2 月 30 日、平年 2 月 29 日及小月 31 日明確拒絕，不沿用舊版正常化。","先要求全部四個輸入，再驗證。域外輸入走原生 1÷0 的 Math ERROR 分支，不輸出虛構日期。","程式自行設定 Fix 0 供 Rnd 整數運算；成功最後一次輸出後及可控拒絕分支都重設 Norm 1，不還原先前 Fix/Sci/Norm。若手動中止、輸入本身報錯或其他提前中止，可能保留 Fix 0，請手動設定 Norm 1。角度與統計頻率不變。","日序直接加減，年份用平均年長跳至候選，再作最多一次年首修正；月份最多扣除 11 次。不是逐天或逐年遍歷巨額位移。","容量一律由 DualCalc 估算，390／680 B 是最多四槽共享總量；語法支持不代表容量可存，沒有容量豁免。","本次實測 DualCalc 估算 533 B：未達 390 B 目標，fx-3650P II 原生語法可準備但儲存被容量限制拒絕，不能宣稱该機可存／可執行；680 B 機型的空白共用記憶可存此估算大小。未證明 390 B 解法不可能，沒有實機 byte 實測。","fx-3650P II 指令依官方手冊 E-16、E-24、E-46…E-51；fx-50FH II 完整 exact-model 手冊未核實，仍為 pending。模擬回歸不是實體裝置驗證，未宣稱 hardware verified。","網頁換行抄入實機時以 : 分隔；所有暫存先寫後讀，會改寫七個記憶及 Ans。"],tags:["日期","星期","閏年","七記憶","原生指令"],difficulty:"進階",source:{label:"Casio fx-3650P II 官方 User's Guide（原生語法依據）",url:"https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf",note:"已核對本地官方 PDF；日期演算法為本次重寫，容量非硬體實測。"},test:{inputs:[2024,1,1,31],expected:["2024","2","1","3","32","1","335"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},i={id:"eq-cubic-full",nameZh:"三次方程全根（實根／複根及降階）",nameEn:"Cubic: all roots, including complex and lower degrees",category:"equation",summary:"求 ax³+bx²+cx+d=0 的全部根（計重數），包括三個實根、重根及共軛複根；a=0 自動降為二次、一次或常數方程。",formula:"s=b/(3a), P=c/(3a)−s², Q=d/(2a)−sc/(2a)+s³, Δ=Q²+P³；x=t−s；u³=−Q−√Δ（Q>0）或 −Q+√Δ（Q≤0），v=−P/u。",code:`Deg:?→A:?→B:?→C:?→D
A=0⇒Goto 6
B÷(3A)→B
(D÷A-B×C÷A)÷2+B³→D
C÷(3A)-B²→C
C³+D²→X
Abs(X)≤1e-13×(Abs(C³)+D²)⇒0→X
X<0⇒Goto 1
√(X)→Y
D>0⇒-Y→Y
∛(Y-D)→Y
0→X
Y≠0⇒-C÷Y→X
Y²+X²+C→M
M≠0⇒-2D÷M→M
√(3)×Abs(Y-X)÷2→Y
-M÷2-B→X
3◢:M-B◢:0◢
Goto 2
Lbl 1
√(-C)→Y
cos⁻¹(-D÷Y³)÷3→D
3◢
For 0→A To 2
2Y×cos(D+120A)-B◢:0◢
Next
Goto 9
Lbl 6
B=0⇒Goto 7
C÷B→C:D÷B→D
C²-4D→Y
2◢
Y<0⇒Goto 3
√(Y)→Y
C<0⇒-Y→Y
-(C+Y)÷2→X
0→Y
X≠0⇒D÷X→Y
X◢:0◢:Y◢:0◢
Goto 9
Lbl 3
-C÷2→X:√(-Y)÷2→Y
Lbl 2
X◢:Y◢:X◢:-Y◢
Goto 9
Lbl 7
C=0⇒Goto 8
1◢:-D÷C◢:0◢
Goto 9
Lbl 8
0→X:D=0⇒-1→X:X◢
Lbl 9`,inputs:["A=a、B=b、C=c、D=d：依次輸入 ax³+bx²+cx+d=0 的四個實係數（容許 a=0）"],outputs:["第一數 N：3／2／1 為多項式次數與根數（計重數）；0=非零常數方程無解；−1=恆等零方程有無限多解。","N>0 後恰有 N 組 (Re(x), Im(x))，每組先實部再虛部；實根的虛部為 0。無解／無限多解只輸出 N。","三實根以三角分支 k=0,1,2 順序；其餘三次先實根，再共軛 +Im、−Im；二次實根按穩定 q 法順序，不保證大小排序。"],usage:"以 COMP 儲存及執行；程式開頭 Deg 設為角度制（完成後仍保留 DEG）。依序輸入 a,b,c,d，每次按 EXE；記錄第一數 N，然後每按 EXE 記錄一數，將其後 2N 個數配成 Re/Im。例 N=3 必有七數，不再輸出舊版判別式／極值或單根殘差。",example:{input:"x³−6x²+11x−6=0",output:"3；(3,0)、(1,0)、(2,0)"},notes:["全部根計重數：三重零根輸出 3,0,0,0,0,0,0；−1 不是根數而是無限解標記。覆寫 A/B/C/D/X/Y/M 及 Ans，無需清除記憶。","使用原生 ∛（實機 ³√，支援負數）、√、Abs、cos⁻¹、cos、For/Goto/條件及 Deg；沒有 E/F、Int、Stop、RanInt 或自訂函數。","Δ≥0 選絕對值較大的立方根項 u，u≠0 時 v=−P/u；t=−2Q/(u²+v²+P) 避免 u+v 在 P>0、Q≈0 時相消，三重根分母為 0 時 t=0。二次採 q 法，q=0 時兩根皆零。","有限精度分辨率：|Δ|≤10⁻¹³(|P³|+Q²) 視作 Δ=0。這是近重根解析度政策而非精確代數判別；該帶內可能把微小複虛部／實根分裂合併。帶外近重根仍病態；不保證任意近重根的前向誤差。","有效數值域：四係數及首一化比值、s²/s³、P³、Q²、平方／立方根及所有算術中間值須在官方非零 10⁻⁹⁹ 至 <10¹⁰⁰（或 0）範圍。極端比例、巨大位移及係數相消可能超界或失去根資訊；先共同縮放係數及必要時另作變數尺度變換。不能由小殘差保證病態根準確。","本版 DualCalc 估算 467 B：超出 fx-3650P II 共享 390 B（77 B），可在 680 B 共享容量內儲存，但需留足其他槽空間。指令由 3650 官方指南支持不代表本完整程式能在 3650 儲存；不繞過容量，也不以單根版冒充全解。估算並非逐 token 實機量測。","fx-50FH II 的 exact 完整手冊未核實；容量符合不代表實機相容。15 位工作精度／10 位顯示，無實體硬件驗證。網頁換行抄入實機必須改為 :；所有結果以 ◢ 暫停。"],tags:["三次方程","全部根","Cardano","複根","重根","降階"],difficulty:"進階",runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"},source:{label:"CASIO fx-3650P II 官方指南",url:"https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf",note:"E-19 根函數；E-43 共享容量；E-46–50 程式與角度設定；E-54–55 精度／數值範圍。非實機驗證。"},test:{inputs:[1,-6,11,-6],expected:["3","3","0","1","0","2","0"],tolerance:1e-8}},d=[{id:"fx-50FHII",label:"fx-50FH II",short:"50FH",capacity:680},{id:"fx-3650PII",label:"fx-3650P II",short:"3650",capacity:390}],l=[{id:"equation",label:"方程",labelEn:"EQUATIONS",blurb:"二次、聯立、指數與直線方程",accent:"#2c4b66"},{id:"algebra",label:"代數",labelEn:"ALGEBRA",blurb:"數列、多項式、二項式係數",accent:"#7d6a4a"},{id:"number",label:"數論",labelEn:"NUMBER THEORY",blurb:"GCD、LCM、質數與質因數",accent:"#5f7355"},{id:"geometry",label:"幾何",labelEn:"GEOMETRY",blurb:"圓、三角形、圓錐與座標",accent:"#8a5a3b"},{id:"trig",label:"三角",labelEn:"TRIGONOMETRY",blurb:"正弦、餘弦、面積與角度",accent:"#6b5a7a"},{id:"statistics",label:"統計",labelEn:"STATISTICS",blurb:"平均、標準差、回歸與概率",accent:"#3f6b6b"},{id:"finance",label:"財務",labelEn:"FINANCE",blurb:"複利、單利、供款與百分比",accent:"#8a6a2f"},{id:"calculus",label:"數值法",labelEn:"NUMERICAL",blurb:"牛頓法、二分法、梯形積分",accent:"#6a4a4a"},{id:"date",label:"日期",labelEn:"DATE",blurb:"閏年、星期與一年中的第幾天",accent:"#4a5f7a"},{id:"fun",label:"趣味",labelEn:"PLAY",blurb:"猜數字、骰子、乘數表、費氏",accent:"#7a4a5a"},{id:"web",label:"網絡精選",labelEn:"WEB PICKS",blurb:"公開 DSE 程式庫與名師版本，逐一驗算",accent:"#4a6b7a"}];function s(e){return e==="fx-50FHII"?680:390}function c(e,n,a){return n<=s(a)}function m(e,n){return e.compatibility?.[n]??"pending"}function f(e){return e.code.replace(/\r?\n/g,":")}const x=[{id:"eq-quadratic",nameZh:"一元二次方程（實根）",nameEn:"Quadratic roots",category:"equation",summary:"輸入 a、b、c，先顯示判別式 Δ，再顯示兩個實根；Δ<0 時顯示實部。",formula:"Δ=b²−4ac；q=−(b+sign(b)√Δ)/2；實根 q/a 與 c/q（按原 ± 順序顯示）",code:`?→A:?→B:?→C
A=0⇒Goto 4
B²-4×A×C→D
D◢
D<0⇒Goto 1
If B<0:Then (-B+√(D))÷2→X:Else (-B-√(D))÷2→X:IfEnd
X=0⇒Goto 3
If B<0:Then X÷A◢:C÷X◢:Else C÷X◢:X÷A◢:IfEnd
Goto 2
Lbl 3:0◢:0◢:Goto 2
Lbl 1:-B÷(2×A)◢
Goto 2
Lbl 4:1÷0
Lbl 2`,inputs:["A = a（二次項係數）","B = b（一次項係數）","C = c（常數項）"],outputs:["Δ = b² − 4ac","Δ≥0：x₁、x₂","Δ<0：實部 −b/2a"],usage:"依序輸入三個係數，每輸入一個按 EXE。第一個輸出是判別式；若 Δ≥0 會再顯示兩個根。",example:{input:"a=1, b=−3, c=2",output:"Δ=1；x₁=2；x₂=1"},notes:["a≠0；Δ≥0 用 q 法減少小根相消，q=0 時兩根皆 0。","Δ<0 僅輸出實部；虛部大小 √(−Δ)/(2|a|)。判別式接近零及係數尺度極端仍受有限精度／範圍限制。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","二次","判別式"],difficulty:"入門",test:{inputs:[1,-3,2],expected:["1","2","1"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"eq-linear2",nameZh:"二元一次聯立方程（Cramer）",nameEn:"2×2 linear system",category:"equation",summary:"以克萊姆法則解 a₁x+b₁y=c₁、a₂x+b₂y=c₂，先輸出 x 再輸出 y。",formula:"x = (c₁b₂−b₁c₂)/D，y = (a₁c₂−c₁a₂)/D，D=a₁b₂−b₁a₂",code:`?→A:?→B:?→C:?→D:?→X:?→Y
AX-BD→M
M=0⇒Goto 1
(CX-BY)÷M◢
(AY-CD)÷M◢
Goto 2
Lbl 1
0◢
Lbl 2`,inputs:["A,B,C = 第一式 a₁,b₁,c₁","D,X,Y = 第二式 a₂,b₂,c₂"],outputs:["x","y","D=0 時輸出 0（無唯一解）"],usage:"把兩條方程寫成 ax+by=c，依次輸入六個係數。",example:{input:"x+y=3；2x−y=0",output:"x=1；y=2"},notes:["D=0 代表無唯一解（平行或重合），程式只輸出 0。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","聯立方程","Cramer"],difficulty:"入門",test:{inputs:[1,1,3,2,-1,0],expected:["1","2"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"eq-vertex",nameZh:"拋物線頂點與判別式",nameEn:"Parabola vertex",category:"equation",summary:"由 y=ax²+bx+c 直接輸出對稱軸 x、頂點 y 值與判別式。",formula:"x = −b/2a，y = c − b²/4a，Δ = b²−4ac",code:`?→A:?→B:?→C
-B÷(2A)◢
C-B²÷(4A)◢
B²-4AC◢`,inputs:["A = a","B = b","C = c"],outputs:["對稱軸 x","頂點 y 值","判別式 Δ"],usage:"輸入三個係數，依序讀出對稱軸、頂點 y 值、判別式。",example:{input:"y=x²−4x+3",output:"x=2；y=−1；Δ=4"},notes:["a≠0；不處理一次或常數函數。","a>0 時頂點是最小值；a<0 時是最大值。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","拋物線","頂點"],difficulty:"入門",test:{inputs:[1,-4,3],expected:["2","-1","4"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"eq-exp",nameZh:"指數方程 aˣ = b",nameEn:"Exponential equation",category:"equation",summary:"用換底公式解 aˣ=b，a>0、a≠1、b>0。",formula:"x = log b / log a",code:`?→A:?→B
log(B)÷log(A)◢`,inputs:["A = 底數 a","B = 真數 b"],outputs:["x"],usage:"輸入 a 與 b，直接得到指數 x。",example:{input:"2ˣ=8",output:"x=3"},notes:["b≤0 或 a≤0 會出現 Math ERROR。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","指數","對數"],difficulty:"入門",test:{inputs:[2,8],expected:["3"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"eq-line",nameZh:"兩點求直線方程",nameEn:"Line through two points",category:"equation",summary:"輸入兩點座標，輸出斜率 m 與 y 截距 c。",formula:"m=(y₂−y₁)/(x₂−x₁)，c=y₁−m x₁",code:`?→A:?→B:?→C:?→D
(D-B)÷(C-A)◢
B-A×((D-B)÷(C-A))◢`,inputs:["A,B = 第一點 (x₁,y₁)","C,D = 第二點 (x₂,y₂)"],outputs:["斜率 m","y 截距 c"],usage:"依次輸入 x₁、y₁、x₂、y₂。",example:{input:"(1,2) 與 (3,6)",output:"m=2；c=0"},notes:["x₁=x₂ 時是垂直線，斜率無定義，會出現 Math ERROR。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","直線","斜率"],difficulty:"入門",test:{inputs:[1,2,3,6],expected:["2","0"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"alg-horner",nameZh:"三次多項式求值（Horner）",nameEn:"Cubic Horner",category:"algebra",summary:"計算 ax³+bx²+cx+d 在 x 的值，使用 Horner 法減少運算。",formula:"((ax+b)x+c)x+d",code:`?→A:?→B:?→C:?→D:?→X
((AX+B)X+C)X+D◢`,inputs:["A,B,C,D = 係數","X = 代入值"],outputs:["多項式的值"],usage:"由最高次項係數開始輸入，最後輸入 x。",example:{input:"2x³+3x²+4x+5，x=2",output:"41"},notes:["同樣方法可推廣到更高次多項式。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","多項式","Horner"],difficulty:"入門",test:{inputs:[2,3,4,5,2],expected:["41"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"alg-ncr",nameZh:"二項式係數 nCr",nameEn:"Binomial coefficient",category:"algebra",summary:"用階乘公式計算 C(n,r)，適合展開二項式時查係數。",formula:"C(n,r) = n! / (r!(n−r)!)",code:`?→A:?→B
A!÷(B!(A-B)!)◢`,inputs:["A = n","B = r"],outputs:["C(n,r)"],usage:"輸入 n 與 r，r 必須是 0 至 n 的整數。",example:{input:"C(5,2)",output:"10"},notes:["階乘版本的整數有效域為 0≤r≤n≤69；不要以最終結果較小為由接受 n! 超域。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","二項式","組合"],difficulty:"入門",test:{inputs:[5,2],expected:["10"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"alg-ap",nameZh:"等差數列第 n 項與和",nameEn:"Arithmetic sequence",category:"algebra",summary:"輸入首項、公差、項數，輸出第 n 項與首 n 項和。",formula:"Tₙ=a+(n−1)d，Sₙ=n(2a+(n−1)d)/2",code:`?→A:?→B:?→C
A+(C-1)B◢
C(2A+(C-1)B)÷2◢`,inputs:["A = 首項 a","B = 公差 d","C = 項數 n"],outputs:["Tₙ","Sₙ"],usage:"依次輸入 a、d、n。",example:{input:"2, 3, 5 項",output:"T₅=14；S₅=40"},notes:["n 必須是正整數；每一步及結果須在計算範圍內。","n 必須是正整數。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","數列","等差"],difficulty:"入門",test:{inputs:[2,3,5],expected:["14","40"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"alg-gp",nameZh:"等比數列第 n 項與和",nameEn:"Geometric sequence",category:"algebra",summary:"輸入首項、公比、項數，輸出第 n 項與首 n 項和。",formula:"Tₙ=arⁿ⁻¹，Sₙ=a(1−rⁿ)/(1−r)",code:`?→A:?→B:?→C
C=1⇒Goto 1
A×B^(C-1)◢
If B=1:Then A×C◢:Else A×(1-B^C)÷(1-B)◢:IfEnd
Goto 9
Lbl 1:A◢:A◢
Lbl 9`,inputs:["A = 首項 a","B = 公比 r","C = 項數 n"],outputs:["Tₙ","Sₙ"],usage:"n 為正整數；n=1 直接回首項及和，r=1 回 na，不計算 0^0。",example:{input:"2, 3, 4 項",output:"T₄=54；S₄=80"},notes:["r 可為實數，須使每步冪次及乘除合法；接近 r=1 的和可能有相减誤差。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","數列","等比"],difficulty:"入門",test:{inputs:[2,3,4],expected:["54","80"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"alg-abs",nameZh:"絕對值方程 |ax+b|=c",nameEn:"Absolute value equation",category:"algebra",summary:"解 |ax+b|=c，輸出兩個分支的解。",formula:"x=(c−b)/a 或 x=(−c−b)/a",code:`?→A:?→B:?→C
(C-B)÷A◢
(-C-B)÷A◢`,inputs:["A = a","B = b","C = c（c≥0）"],outputs:["x₁","x₂"],usage:"輸入 a、b、c，c 必須非負。",example:{input:"|2x+1|=5",output:"x=2；x=−3"},notes:["a≠0、c≥0；不處理 a=0 的恆等式或無解分類。","c=0 時兩個解相同；c<0 時無解，程式仍會輸出兩個數。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","絕對值"],difficulty:"入門",test:{inputs:[2,1,5],expected:["2","-3"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"nth-gcd",nameZh:"最大公因數（輾轉相減）",nameEn:"GCD by subtraction",category:"number",summary:"用輾轉相減法求兩個正整數的 GCD，不需除法函數。",formula:"gcd(a,b)=gcd(a−b,b)",code:`?→A:?→B
Abs(A)→A:Abs(B)→B
While B>0
A→C:B→D
While 2×D<C+1:2×D→D:WhileEnd
While D>B
C>D-1⇒C-D→C
D÷2→D
WhileEnd
C>B-1⇒C-B→C
B→A:C→B
WhileEnd
A◢`,inputs:["A = 正整數 a","B = 正整數 b"],outputs:["gcd(a,b)"],usage:"整數 |A|,|B|≤10¹⁰；使用倍增相减的 Euclid 餘數法；約定 gcd(0,0)=0。",example:{input:"gcd(48,18)",output:"6"},notes:["支援零及負整數的絕對值；避免逐一相减的極慢情況。只承諾整數有效域。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["數論","GCD"],difficulty:"入門",test:{inputs:[48,18],expected:["6"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"nth-lcm",nameZh:"最小公倍數",nameEn:"LCM",category:"number",summary:"先以輾轉相減求 GCD，再用 ab/gcd 得 LCM。",formula:"lcm(a,b)=ab/gcd(a,b)",code:`?→A:?→B
Abs(A)→A:Abs(B)→B:A→X:B→Y
While B>0
A→C:B→D
While 2×D<C+1:2×D→D:WhileEnd
While D>B
C>D-1⇒C-D→C
D÷2→D
WhileEnd
C>B-1⇒C-B→C
B→A:C→B
WhileEnd
If A=0:Then 0→M:Else (X÷A)×Y→M:IfEnd
M◢`,inputs:["A = 正整數 a","B = 正整數 b"],outputs:["lcm(a,b)"],usage:"整數 |A|,|B|≤10¹⁰；先求 gcd，再先除後乘；任一為零時 lcm=0。",example:{input:"lcm(12,18)",output:"36"},notes:["M 存最小公倍數，不再存原始乘積；中間及結果仍須在計算範圍內。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["數論","LCM"],difficulty:"入門",test:{inputs:[12,18],expected:["36"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"nth-prime",nameZh:"質數檢查",nameEn:"Prime test",category:"number",summary:"輸出 1 代表質數、0 代表非質數；只試除至 √n。",formula:"n 為質數 ⇔ 沒有 2≤d≤√n 使 d|n",code:`?→A
A<2⇒Goto 0
2→B
While B²<A+1
A→C:B→D
While 2×D<C+1:2×D→D:WhileEnd
While D>B
C>D-1⇒C-D→C
D÷2→D
WhileEnd
C>B-1⇒C-B→C
C=0⇒Goto 0
If B=2:Then 3→B:Else B+2→B:IfEnd
WhileEnd
1◢:Goto 9
Lbl 0:0◢
Lbl 9`,inputs:["A = 待檢查的正整數"],outputs:["1 = 質數；0 = 非質數"],usage:"整數 0≤n≤10¹⁰；試除到 √n，每次用倍增相减求餘數，不用 Int/Stop。",example:{input:"97",output:"1"},notes:["1 不是質數。大質數試除仍昂貴；超出執行預算不是硬體容量或質數答案。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["數論","質數"],difficulty:"入門",test:{inputs:[97],expected:["1"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"nth-factor",nameZh:"質因數分解",nameEn:"Prime factorization",category:"number",summary:"由小至大逐個輸出質因數，重複因數會重複顯示。",formula:"n = p₁×p₂×…×pₖ",code:`?→A
2→B
While A>1
B²>A⇒Goto 1
A→C:B→D
While 2×D<C+1:2×D→D:WhileEnd
While D>B
C>D-1⇒C-D→C
D÷2→D
WhileEnd
C>B-1⇒C-B→C
If C=0:Then B◢:A÷B→A:Else If B=2:Then 3→B:Else B+2→B:IfEnd:IfEnd
WhileEnd
Goto 9
Lbl 1:A◢
Lbl 9`,inputs:["A = 大於 1 的整數"],outputs:["質因數（逐個）"],usage:"整數 2≤n≤10¹⁰。試除只到剩餘值的平方根；倍增相减求餘數，剩餘質數直接輸出。",example:{input:"84",output:"2, 2, 3, 7"},notes:["輸出升序質因數含重複；無 Int、Stop，不計算無用後續因數。大質數仍可能耗盡模擬器執行預算。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["數論","質因數"],difficulty:"入門",test:{inputs:[84],expected:["2","2","3","7"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"nth-reverse",nameZh:"反轉整數位",nameEn:"Reverse digits",category:"number",summary:"把整數的數位倒轉，例如 1234 變成 4321。",formula:"逐位取餘數並累乘 10",code:`?→A
A<0⇒Goto 1:A>9999999999⇒Goto 1
0→B
While A>0
A→C:0→D:10→X:1→Y
While 2×X<C+1:2×X→X:2×Y→Y:WhileEnd
While X>9
If C>X-1:Then C-X→C:D+Y→D:IfEnd
X÷2→X:Y÷2→Y
WhileEnd
C→M:While M>1:M-1→M:WhileEnd:M=1⇒0→M
Abs(M)>0⇒Goto 1
10×B+C→B:D→A
WhileEnd
B◢:Goto 9
Lbl 1:1÷0
Lbl 9`,inputs:["A = 非負整數"],outputs:["倒轉後的整數"],usage:"只接受整數 0…9999999999。用倍增除 10 同時取得商及餘數，不用 Int；尾零反轉後會消失。",example:{input:"1234",output:"4321"},notes:["拒絕負数、超過十位及小數；0 輸出 0。覆寫七個可用記憶。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["數論","數位"],difficulty:"入門",test:{inputs:[1234],expected:["4321"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"geo-circle",nameZh:"圓面積與周長",nameEn:"Circle area & circumference",category:"geometry",summary:"輸入半徑，輸出圓面積與周長。",formula:"A=πr²，C=2πr",code:`?→A
πA²◢
2πA◢`,inputs:["A = 半徑 r"],outputs:["面積","周長"],usage:"輸入半徑，先讀面積再讀周長。",example:{input:"r=3",output:"A=28.27433388；C=18.84955592"},notes:["π 使用計算機內置常數。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["幾何","圓"],difficulty:"入門",test:{inputs:[3],expected:["28.27433388","18.84955592"],tolerance:1e-8},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"geo-heron",nameZh:"海倫公式三角形面積",nameEn:"Heron's formula",category:"geometry",summary:"已知三邊長，用海倫公式求三角形面積。",formula:"排序 a≥b≥c：Area=¼√[(a+(b+c))(c−(a−b))(c+(a−b))(a+(b−c))]",code:`?→A:?→B:?→C
If A<B:Then A→D:B→A:D→B:IfEnd
If B<C:Then B→D:C→B:D→C:IfEnd
If A<B:Then A→D:B→A:D→B:IfEnd
√((A+(B+C))×(C-(A-B))×(C+(A-B))×(A+(B-C)))÷4◢`,inputs:["A,B,C = 三邊長"],outputs:["面積"],usage:"輸入三邊長，三數必須能組成三角形。",example:{input:"3, 4, 5",output:"6"},notes:["a,b,c>0 且 a≤b+c；等號為退化零面積。排序因式減少極瘦三角形相消；極端尺度仍可能超範圍。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["幾何","三角形","面積"],difficulty:"入門",test:{inputs:[3,4,5],expected:["6"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"geo-pythag",nameZh:"畢氏定理求斜邊",nameEn:"Pythagorean hypotenuse",category:"geometry",summary:"已知直角兩邊，求斜邊長度。",formula:"c=√(a²+b²)",code:`?→A:?→B
√(A²+B²)◢`,inputs:["A,B = 兩條直角邊"],outputs:["斜邊 c"],usage:"輸入兩條直角邊，讀取斜邊。",example:{input:"3, 4",output:"5"},notes:["如要求直角邊，可改用 √(c²−a²)。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["幾何","畢氏定理"],difficulty:"入門",test:{inputs:[3,4],expected:["5"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"geo-cone",nameZh:"圓錐體積",nameEn:"Cone volume",category:"geometry",summary:"輸入底面半徑與高，計算圓錐體積。",formula:"V=πr²h/3",code:`?→A:?→B
πA²B÷3◢`,inputs:["A = 底面半徑 r","B = 高 h"],outputs:["體積 V"],usage:"輸入半徑與高。",example:{input:"r=3, h=4",output:"37.69911184"},notes:["圓柱體積的改法是刪去 ÷3，得到 πr²h；不可把 ÷3 改成 ×3。","r、h≥0 且使用同一長度單位；輸出立方單位，所有中間運算亦須合法。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["幾何","圓錐","體積"],difficulty:"入門",test:{inputs:[3,4],expected:["37.69911184"],tolerance:1e-8},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"geo-distance",nameZh:"兩點距離與中點",nameEn:"Distance & midpoint",category:"geometry",summary:"輸入兩點座標，輸出距離與中點座標。",formula:"d=√((x₂−x₁)²+(y₂−y₁)²)，M=((x₁+x₂)/2,(y₁+y₂)/2)",code:`?→A:?→B:?→C:?→D
√((C-A)²+(D-B)²)◢
(A+C)÷2◢
(B+D)÷2◢`,inputs:["A,B = 點一 (x₁,y₁)","C,D = 點二 (x₂,y₂)"],outputs:["距離","中點 x","中點 y"],usage:"依次輸入兩點的 x、y 座標。",example:{input:"(0,0) 與 (3,4)",output:"d=5；M=(1.5,2)"},notes:["實數座標；先取差向量求距離，座標差仍須在 15 位精度分辨。","距離必為非負數。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["幾何","座標","距離"],difficulty:"入門",test:{inputs:[0,0,3,4],expected:["5","1.5","2"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"tri-sine",nameZh:"正弦定理求邊",nameEn:"Sine rule",category:"trig",summary:"已知一邊及兩角，用正弦定理求另一邊。",formula:"b = a sin B / sin A",code:`?→A:?→B:?→C
A×sin(C)÷sin(B)◢`,inputs:["A = 已知邊 a","B = a 的對角 A（度）","C = 要求的邊的對角 B（度）"],outputs:["邊 b"],usage:"輸入已知邊、它的對角、目標邊的對角；角度以度為單位。",example:{input:"a=10, A=30°, B=90°",output:"b=20"},notes:["角度單位依 SETUP；a>0、兩內角>0 且和<半周。","SETUP 選 Rad 時，角度要以弧度輸入。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","三角","正弦定理"],difficulty:"入門",test:{inputs:[10,30,90],expected:["20"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"tri-cosine",nameZh:"餘弦定理求邊",nameEn:"Cosine rule",category:"trig",summary:"已知兩邊及夾角，求第三邊。",formula:"c=√((a−b)²+4ab sin²(C/2))",code:`Deg:?→A:?→B:?→C
√((A-B)²+4×A×B×sin(C÷2)²)◢`,inputs:["A,B = 兩邊","C = 夾角（度）"],outputs:["第三邊 c"],usage:"a,b>0，0<C<180 度；程式設 DEG，完成後保留 DEG。",example:{input:"3, 4, 90°",output:"5"},notes:["半角式減少 a≈b、C 很小時的相消；並非所有尺度下都避免溢位。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","三角","餘弦定理"],difficulty:"入門",test:{inputs:[3,4,90],expected:["5"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"tri-area",nameZh:"兩邊夾角三角形面積",nameEn:"Triangle area by sine",category:"trig",summary:"已知兩邊及夾角，用 ½ab sin C 求面積。",formula:"Area = ½ab sin C",code:`?→A:?→B:?→C
AB sin(C)÷2◢`,inputs:["A,B = 兩邊","C = 夾角（度）"],outputs:["面積"],usage:"輸入兩邊及夾角。",example:{input:"3, 4, 30°",output:"3"},notes:["角度單位依 SETUP；範例須 DEG。兩邊>0，夾角在 0 與半周之間。","角度單位跟隨 SETUP 的 Deg/Rad/Gra。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","三角","面積"],difficulty:"入門",test:{inputs:[3,4,30],expected:["3"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"tri-angle",nameZh:"直角三角形求角",nameEn:"Right triangle angle",category:"trig",summary:"已知對邊與鄰邊，用 tan⁻¹ 求角（度）。",formula:"θ=tan⁻¹(opposite/adjacent)",code:`?→A:?→B
tan⁻¹(A÷B)◢`,inputs:["A = 對邊","B = 鄰邊"],outputs:["角度 θ（度）"],usage:"輸入對邊與鄰邊，讀取角度。",example:{input:"3, 4",output:"36.86989765"},notes:["SETUP 選 Rad 時輸出弧度。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","三角","反三角"],difficulty:"入門",test:{inputs:[3,4],expected:["36.86989765"],tolerance:1e-8},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"sta-mean",nameZh:"平均數與樣本標準差",nameEn:"Mean & sample SD",category:"statistics",summary:"先輸入樣本數 n，再逐個輸入數據，輸出平均數與樣本標準差 s。",formula:"Welford：μ←μ+(x−μ)/k；S←S+(x−μ_old)(x−μ_new)；s=√(S/(n−1))",code:`?→A
0→B:0→C
For 1→D To A
?→X
X-B→Y
B+Y÷D→B
C+Y×(X-B)→C
Next
B◢
√(C÷(A-1))◢`,inputs:["A = 樣本數 n","X = 每個數據（重複 n 次）"],outputs:["平均數 x̄","樣本標準差 s"],usage:"n 為整數且 n≥2。逐筆輸入，使用 Welford 中央平方和，避免原始平方和相減。",example:{input:"n=3；1,2,3",output:"x̄=2；s=1"},notes:["改寫 A/B/C/D/X/Y；樣本標準差用 n−1，母體版本可改為 n。","輸入差小於 15 位可分辨尺度時仍可能失真；沒有把負變異數任意夾為零。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","統計","標準差"],difficulty:"中階",test:{inputs:[3,1,2,3],expected:["2","1"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"sta-reg",nameZh:"線性回歸 y=mx+c",nameEn:"Linear regression",category:"statistics",summary:"輸入 n 對數據，輸出斜率 m、截距 c 與相關係數 r。",formula:"中心化：m=Sxy/Sxx；c=ȳ−m x̄；r=Sxy/(√Sxx √Syy)",code:`?→X
0→B:0→C:0→D:0→M
For 1→A To X
?→X:?→Y
X-B→X:Y-C→Y
B+X÷A→B:C+Y÷A→C
D+X²×((A-1)÷A)→D
M+X×Y×((A-1)÷A)→M
Next
A-1→A
M÷D◢
C-B×(M÷D)◢
0→Y
For 1→X To A
?→B
Y+(B-C)²→Y
Next
M÷(√(D)×√(Y))◢`,inputs:["X = 數據對數 n（整數 n≥2）","X,Y = 每對 x,y，先輸入 n 對","B = 第二輪依原次序重新輸入全部 n 個 y"],outputs:["斜率 m","截距 c","相關係數 r"],usage:"先輸入 n，再輸入每對 x,y。先讀 m、c；然後必須重新输入同一組 n 個 y，最後讀 r。兩輪設計只需 A/B/C/D/X/Y/M。",example:{input:"(1,2),(2,4),(3,6)",output:"m=2；c=0；r=1"},notes:["首轮 Welford 更新平均、Sxx、Sxy；第二輪用同一平均累加 Syy。For 的上限在進入時取值，第一輪可重用 X。","所有 x 相同則 m/c 未定；所有 y 相同則 r 未定（m=0、c 可先輸出）。","第二輪 y 必須與第一輪完全相同；大偏移下截距仍可能消去，不承諾逐位準確。","此修正版輸入契約比原版多 n 個 y；例題及測試已同步。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","統計","回歸"],difficulty:"進階",test:{inputs:[3,1,2,2,4,3,6,2,4,6],expected:["2","0","1"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"sta-binomial",nameZh:"二項分布概率",nameEn:"Binomial probability",category:"statistics",summary:"計算 P(X=k)=C(n,k)pᵏ(1−p)ⁿ⁻ᵏ。",formula:"P(X=k)=C(n,k)pᵏ(1−p)ⁿ⁻ᵏ",code:`?→A:?→B:?→C
A=0⇒Goto 1
If C=0:Then B=0◢:Goto 9:IfEnd
If C=1:Then B=A◢:Goto 9:IfEnd
A!÷(B!×(A-B)!)×C^B×(1-C)^(A-B)◢
Goto 9
Lbl 1:1◢
Lbl 9`,inputs:["A = n","B = k","C = p（0≤p≤1）"],outputs:["P(X=k)"],usage:"n、k 為整數且 0≤k≤n≤69，0≤p≤1。先處理 n=0、p=0、p=1，避免 0^0。",example:{input:"n=3, k=2, p=0.5",output:"0.375"},notes:["p 以小數輸入。此階乘版本只承諾 n≤69；極小概率可能失去相對有效位或下溢。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","概率","二項分布"],difficulty:"入門",test:{inputs:[3,2,.5],expected:["0.375"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"sta-weighted",nameZh:"加權平均",nameEn:"Weighted mean",category:"statistics",summary:"輸入兩組分數與權重，計算加權平均。",formula:"x̄=(w₁x₁+w₂x₂)/(w₁+w₂)",code:`?→A:?→B:?→C:?→D
(AB+CD)÷(B+D)◢`,inputs:["A = 分數一","B = 權重一","C = 分數二","D = 權重二"],outputs:["加權平均"],usage:"依次輸入分數、權重、分數、權重。",example:{input:"80×3, 90×2",output:"84"},notes:["權重總和不能為 0。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["統計","加權平均"],difficulty:"入門",test:{inputs:[80,3,90,2],expected:["84"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"sta-median3",nameZh:"三數中位數",nameEn:"Median of three",category:"statistics",summary:"把三個數排序，輸出中間值；只用比較與交換。",formula:"排序後取第二個數",code:`?→A:?→B:?→C
If A>B:Then A→D:B→A:D→B:IfEnd
If B>C:Then B→D:C→B:D→C:IfEnd
If A>B:Then A→D:B→A:D→B:IfEnd
B◢`,inputs:["A,B,C = 三個數"],outputs:["中位數"],usage:"輸入三個數，程式會用 D 作暫存交換。",example:{input:"3, 1, 2",output:"2"},notes:["完成後 A、B、C 已由小至大排列。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["統計","中位數","排序"],difficulty:"中階",test:{inputs:[3,1,2],expected:["2"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"fin-compound",nameZh:"複利本利和",nameEn:"Compound interest",category:"finance",summary:"本金 P、年利率 r%、年數 n，求複利本利和。",formula:"A=P(1+r/100)ⁿ",code:`?→A:?→B:?→C
A(1+B÷100)^C◢`,inputs:["A = 本金 P","B = 年利率 r（%）","C = 年數 n"],outputs:["本利和 A"],usage:"利率以百分數輸入，例如 5% 輸入 5。",example:{input:"P=1000, r=5%, n=2",output:"1102.5"},notes:["每年計息一次；如按月計息，把 r÷100 改為 r÷1200、n 改為 12n。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["財務","複利"],difficulty:"入門",test:{inputs:[1e3,5,2],expected:["1102.5"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"fin-simple",nameZh:"單利本利和",nameEn:"Simple interest",category:"finance",summary:"本金 P、年利率 r%、年數 n，求單利本利和。",formula:"A=P(1+rn/100)",code:`?→A:?→B:?→C
A(1+B C÷100)◢`,inputs:["A = 本金 P","B = 年利率 r（%）","C = 年數 n"],outputs:["本利和 A"],usage:"利率以百分數輸入。",example:{input:"P=1000, r=5%, n=2",output:"1100"},notes:["單利每年利息固定，不會滾存。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["財務","單利"],difficulty:"入門",test:{inputs:[1e3,5,2],expected:["1100"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"fin-loan",nameZh:"每月供款（等額本息）",nameEn:"Monthly loan payment",category:"finance",summary:"貸款額 P、年利率 r%、年數 n，求每月供款。",formula:"M=P i(1+i)^N/((1+i)^N−1)，i=r/1200，N=12n",code:`?→A:?→B:?→C
B÷1200→B:12×C→C
If B=0:Then A÷C→M:Else A×B×(1+B)^C÷((1+B)^C-1)→M:IfEnd
M◢`,inputs:["A = 貸款額 P","B = 年利率 r（%）","C = 年數 n"],outputs:["每月供款 M"],usage:"本金 P≥0、名義年利率 r≥0、年期 n>0 且 12n 為整數月數；每月期末付固定月供。零利率直接用 P/(12n)。",example:{input:"P=100000, r=6%, n=30",output:"M≈599.55"},notes:["年利率為名義百分率，按 r/1200 換月率，非有效年率。","極小非零利率有相減消去，可能不準或報錯；大年期／利率可能中間冪次溢位。","月供存入 M；本例不含費用、逐期貨幣捨入或提前還款。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["財務","貸款","供款"],difficulty:"中階",test:{inputs:[1e5,6,30],expected:["599.5505252"],tolerance:1e-8},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"fin-change",nameZh:"百分數變化",nameEn:"Percentage change",category:"finance",summary:"由舊值與新值計算百分數變化；正數為增加，負數為減少。",formula:"% change=(new−old)/old×100",code:`?→A:?→B
(B-A)÷A×100◢`,inputs:["A = 舊值","B = 新值"],outputs:["百分數變化（%）"],usage:"輸入舊值與新值，讀取百分比。",example:{input:"200 → 250",output:"25（即 +25%）"},notes:["舊值 A≠0；正結果表示增加只在 A>0 成立，A<0 時方向相反。","舊值不能為 0。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["財務","百分比"],difficulty:"入門",test:{inputs:[200,250],expected:["25"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"calc-newton",nameZh:"牛頓法求立方根",nameEn:"Newton cube root",category:"calculus",summary:"用牛頓迭代解 x³=A，輸出近似立方根。",formula:"xₙ₊₁=xₙ−(xₙ³−A)/(3xₙ²)",code:`?→A:?→B
A=0⇒Goto 1
Abs(B)→X:X=0⇒1→X:A<0⇒-X→X
For 1→D To 300
Abs(X³-A)<.000000000001×Abs(A)⇒Goto 2
(2×X+A÷X²)÷3→Y
Y=X⇒Goto 3
Y→X
Next
Lbl 3:1÷0
Goto 9
Lbl 1:0◢:Goto 9
Lbl 2:X◢
Lbl 9`,inputs:["A = 被開方數","B = 初始猜測值"],outputs:["∛A 的近似值"],usage:"輸入實數 A 與猜測 B；A=0 回 0，非零 A 使用與 A 同號的非零初值。最多 300 次，只在相對立方殘差≤10⁻¹² 時輸出。",example:{input:"A=27, B=2",output:"3"},notes:["停止條件是 |x³−A|/|A|≤10⁻¹²，不是相鄰步長或無條件絕對根誤差承諾。","若迭代停滯、超範圍或 300 次仍未達準則則報 Math ERROR；沒有返回未收斂的成功值。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["數值法","牛頓法","立方根"],difficulty:"進階",test:{inputs:[27,2],expected:["3"],tolerance:1e-6},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"calc-bisect",nameZh:"二分法解 x³=A",nameEn:"Bisection method",category:"calculus",summary:"在區間 [B,C] 上用二分法解 x³−A=0，固定迭代 30 次。",formula:"取中點，按 f 的正負收窄區間",code:`?→A:?→B:?→C
For 1→D To 30
(B+C)÷2→X
X³-A→Y
If Y=0:Then X→B:X→C:Break:IfEnd
If Y>0:Then X→C:Else X→B:IfEnd
Next
(B+C)÷2◢`,inputs:["A = 目標值","B = 下界","C = 上界"],outputs:["近似根"],usage:"區間必須包住答案，且 f(B)、f(C) 異號。",example:{input:"A=2, [1,2]",output:"≈1.25992105"},notes:["要求 B≤C、B³≤A≤C³。30 次後理想算術絕對誤差≤(初始C−B)/2³¹；不是固定九位有效數字。","實際仍受中點捨入／停滯及算術範圍限制；此程式只解連續單調函數 x³=A。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["數值法","二分法"],difficulty:"進階",test:{inputs:[2,1,2],expected:["1.25992105"],tolerance:1e-8},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"calc-trapezoid",nameZh:"梯形法數值積分 ∫x²",nameEn:"Trapezoidal rule",category:"calculus",summary:"用 n 個梯形近似 ∫₀ᴬ x² dx，適合 3650P II 沒有 CAS 時的估算。",formula:"∫≈Σ(f(xᵢ)+f(xᵢ₊₁))h/2，h=A/n",code:`?→A:?→B
0→C:A÷B→D
For 0→X To B-1
C+((X×D)²+((X+1)×D)²)×D÷2→C
Next
C◢`,inputs:["A = 上限（下限為 0）","B = 分段數 n"],outputs:["近似積分值"],usage:"COMP 執行；B=n 必須為正整數。A 可為正、零或負，輸出有向梯形近似；固定計算 n 段。",example:{input:"A=1, n=100",output:"0.33335"},notes:["用整數索引避免浮點座標終點漏算；n 增大仍受累積捨入及執行預算限制。","換函數須同時替換 f(X×D) 及 f((X+1)×D) 兩個樣本；中間值亦須在範圍內。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["數值法","積分","梯形法"],difficulty:"進階",test:{inputs:[1,100],expected:["0.33335"],tolerance:1e-8},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"calc-derivative",nameZh:"中央差分求導數",nameEn:"Central difference",category:"calculus",summary:"用中央差分估算 f(x)=x³ 在 X 點的導數，步長 h=0.001。",formula:"f′(x)≈(f(x+h)−f(x−h))/2h",code:`?→A:?→X
A<0⇒Goto 1:A=0⇒Goto 1
X+A=X⇒Goto 1
X-A=X⇒Goto 1
((X+A)³-(X-A)³)÷(2×A)◢
Goto 9
Lbl 1:1÷0
Lbl 9`,inputs:["A = 正步長 h（真正使用）","X = 求導位置"],outputs:["f′(X) 的近似值"],usage:"h>0，且 X±h 必須在 15 位精度可分辨；中央差分近似 x³ 的導數。",example:{input:"h=0.001；X=2",output:"12.000001（真導數 12）"},notes:["理想中央差分值為 3X²+h²，截斷偏差 h²；另有相減捨入。過小 h 會拒絕或失真，過大 h 偏差增加。","此為普通算術教學程式；不使用原生 d/dx，也不保證任意 h 的導數精度。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["數值法","導數","差分"],difficulty:"中階",test:{inputs:[.001,2],expected:["12.000001"],tolerance:1e-10},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"dat-leap",nameZh:"閏年判斷",nameEn:"Leap year test",category:"date",summary:"輸出 1 代表閏年、0 代表平年，包含 100 與 400 年規則。",formula:"被 4 整除，且不被 100 整除；或能被 400 整除",code:`?→A:A→X
While X>399:X-400→X:WhileEnd
X=0→Y
If X>0:Then While X>99:X-100→X:WhileEnd
If X>0:Then While X>3:X-4→X:WhileEnd:X=0→Y:IfEnd:IfEnd
Y◢`,inputs:["A = 年份"],outputs:["1 = 閏年；0 = 平年"],usage:"有效整數公曆年份 1…9999；使用有限相减計算餘 400／100／4，不用 Int 或 Stop。",example:{input:"2024",output:"1"},notes:["1900 平年、2000 閏年；改寫 X/Y，最多約 51 次相减。域外年份不作承諾。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["日期","閏年"],difficulty:"入門",test:{inputs:[2024],expected:["1"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"dat-dow",nameZh:"日期轉星期（Zeller）",nameEn:"Day of week (Zeller)",category:"date",summary:"用 Zeller 同餘公式計算某日是星期幾。",formula:"h=(q+⌊13(m+1)/5⌋+K+⌊K/4⌋+⌊J/4⌋+5J) mod 7",code:`Fix 0:?→A:?→B:?→C
If B<3:Then A-1→A:B+12→B:IfEnd
A÷100→D:Rnd(D)→M:M>D⇒M-1→M
A-100×M→Y
C+5×M+Y→C
13×(B+1)÷5→D:Rnd(D)→X:X>D⇒X-1→X:C+X→C
Y÷4→D:Rnd(D)→X:X>D⇒X-1→X:C+X→C
M÷4→D:Rnd(D)→X:X>D⇒X-1→X:C+X→C
C÷7→D:Rnd(D)→X:X>D⇒X-1→X
C-7×X◢`,inputs:["A = 年","B = 月","C = 日"],outputs:["0=六 1=日 2=一 3=二 4=三 5=四 6=五"],usage:"有效整數公曆日期，年份 1…9999。程式設 FIX 0；Rnd 是四捨五入，再比較並減 1，才取得非負 floor。完成後 FIX 0 留存。",example:{input:"2024-01-01",output:"2（星期一）"},notes:["1、2 月當作上一年的 13、14 月；星期 0=六、1=日、2=一…6=五。","沒有將 Rnd 直接當 floor。需要模型感知 FIX/Rnd 引擎；3650 手冊有文件支持，50FH 詳細語法仍待核。","日期須真實存在；不驗每月日數。覆寫 A/B/C/D/X/Y/M。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["日期","星期","Zeller"],difficulty:"中階",test:{inputs:[2024,1,1],expected:["2"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"dat-doy",nameZh:"一年中的第幾天",nameEn:"Day of year",category:"date",summary:"輸入年月日，輸出該日是一年中的第幾天，會自動處理閏年。",formula:"累加之前月份的天數，閏年 2 月後加 1",code:`?→A:?→B:?→C
C→D
If B>1:Then D+31→D:IfEnd
If B>2:Then D+28→D:IfEnd
If B>3:Then D+31→D:IfEnd
If B>4:Then D+30→D:IfEnd
If B>5:Then D+31→D:IfEnd
If B>6:Then D+30→D:IfEnd
If B>7:Then D+31→D:IfEnd
If B>8:Then D+31→D:IfEnd
If B>9:Then D+30→D:IfEnd
If B>10:Then D+31→D:IfEnd
If B>11:Then D+30→D:IfEnd
A→C
While C>399:C-400→C:WhileEnd
C=0→X
If C>0:Then While C>99:C-100→C:WhileEnd
If C>0:Then While C>3:C-4→C:WhileEnd:C=0→X:IfEnd:IfEnd
If B>2:Then D+X→D:IfEnd
D◢`,inputs:["A = 年","B = 月","C = 日"],outputs:["一年中的第幾天（1–366）"],usage:"輸入有效公曆日期，整數年份 1…9999。先把日數存入 D，再以 C 暫存年餘數，無 Int。",example:{input:"2024-03-01",output:"61"},notes:["平年／世紀年条件已修正；使用已審核無 Int 候選。","只承諾真實存在的日期；不檢查每月天數，非法日期可能正常化或得到無意義值。C 會被覆寫。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["日期","閏年","序號"],difficulty:"中階",test:{inputs:[2024,3,1],expected:["61"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"fun-guess",nameZh:"猜數字（1–100）",nameEn:"Guess the number",category:"fun",summary:"隨機抽出 1–100，提示 1 代表太小、−1 代表太大、0 代表猜中。",formula:"隨機數 + 二分提示",code:`100×Ran#→A:1→M
Lbl 2:A<M⇒Goto 3:M+1→M:Goto 2:Lbl 3
Lbl 0
?→B
B=M⇒Goto 1
B<M⇒1◢
B>M⇒-1◢
Goto 0
Lbl 1
0◢`,inputs:["B = 每次猜測"],outputs:["1 太小；−1 太大；0 猜中"],usage:"每次輸入一個猜測，根據 1／−1 收窄範圍。",example:{input:"答案 50，猜 50",output:"0"},notes:["以手冊無參數 Ran# 映射至 1…100，十個三位小數值对应每一答案；不使用 RanInt#。","每次 RUN 重新抽答案；不承諾硬體 PRNG 序列。未猜中可取消，受模擬器事件／步數預算限制。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["遊戲","隨機","二分"],difficulty:"中階",test:{inputs:[51],expected:["0"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"fun-dice",nameZh:"擲骰子（1–6）",nameEn:"Dice roll",category:"fun",summary:"用 RanInt# 隨機輸出 1 至 6。",formula:"X ~ Uniform{1,…,6}",code:`Lbl 0
1000×Ran#→A
A>995⇒Goto 0
1→B:A>165⇒2→B:A>331⇒3→B:A>497⇒4→B:A>663⇒5→B:A>829⇒6→B
B◢`,inputs:[],outputs:["1–6 的整數"],usage:"按 EXE 執行，每按一次 EXE 再擲一次。",example:{input:"—",output:"4（示例）"},notes:["手冊 Ran# 三位小數的 1000 值中拒絕 996…999；六區各 166 值，避免簡單乘 6 的有限網格偏差。","每次 RUN 擲一次，不是完成後每按 EXE 自動重擲；改寫 A/B，不使用 RanInt#。","拒絕採樣理論上可重試，仍保留模擬器執行預算；不承諾 PRNG 序列。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["遊戲","隨機","骰子"],difficulty:"入門",test:{inputs:[],expected:["4"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"fun-table",nameZh:"乘數表",nameEn:"Times table",category:"fun",summary:"輸入一個數，輸出它與 1 至 10 的乘積。",formula:"a×1, a×2, …, a×10",code:`?→A
For 1→B To 10
AB◢
Next`,inputs:["A = 乘數"],outputs:["10 個乘積"],usage:"輸入乘數，連續按 EXE 讀取。",example:{input:"3",output:"3,6,9,…,30"},notes:["可按 AC 中止。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["遊戲","乘數表","循環"],difficulty:"入門",test:{inputs:[3],expected:["3","6","9","12","15","18","21","24","27","30"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"fun-fib",nameZh:"費氏數列首 n 項",nameEn:"Fibonacci sequence",category:"fun",summary:"輸出費氏數列的前 n 項：0, 1, 1, 2, 3, 5…",formula:"F₁=0，F₂=1，Fₙ=Fₙ₋₁+Fₙ₋₂",code:`?→A
0→B:1→C
For 1→D To A
B◢
If D<A:Then B+C→X:C→B:X→C:IfEnd
Next`,inputs:["A = 項數 n"],outputs:["F₁ 至 Fₙ"],usage:"輸入項數，連續按 EXE 讀取。",example:{input:"n=6",output:"0,1,1,2,3,5"},notes:["n 為正整數；從 F₀=0 起列 n 項。","只在仍需下一項時更新，避免不必要的未來項溢位；較大 n 超出 15 位精確整數，至 n=481 為估計可表示範圍，非實機容量證明。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["遊戲","費氏","循環"],difficulty:"入門",test:{inputs:[6],expected:["0","1","1","2","3","5"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"web-circle",nameZh:"圓心與半徑（一般式）",nameEn:"Circle centre & radius",category:"web",summary:"由圓方程 Ax²+Ay²+Dx+Ey+F=0 直接輸出圓心坐標與半徑。",formula:"圓心 (−D/2A, −E/2A)，r = √(D²+E²−4AF) / 2|A|",code:`?→A:?→B:?→C:?→D
-B÷(2A)◢
-C÷(2A)◢
√(B²+C²-4AD)÷Abs(2A)◢`,inputs:["A = x² 與 y² 的係數（兩者相同）","B = x 的係數 D","C = y 的係數 E","D = 常數項 F"],outputs:["圓心 x 坐標","圓心 y 坐標","半徑 r"],usage:"先把圓方程整理成 Ax²+Ay²+Dx+Ey+F=0，依次輸入 A、D、E、F。",example:{input:"x²+y²−4x+6y−12=0（A=1, D=−4, E=6, F=−12）",output:"圓心 (2, −3)，半徑 5"},notes:["A 不可為 0；D²+E²−4AF<0 時會出現 Math ERROR。","程式變數 A、B、C、D 依次代表公式中的 A、D、E、F，輸入時以畫面提示為準。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","圓方程","圓心","半徑"],difficulty:"入門",source:{label:"WebCal · 圓形的圓心及半徑",url:"https://webcal.freetzi.com/casio.fx-50FH/centre_radius.htm",note:"依原程式改寫變數次序，並以 |A| 修正負係數情況。"},test:{inputs:[-1,4,-6,12],expected:["2","-3","5"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"web-triangle-area",nameZh:"三點求三角形面積",nameEn:"Triangle area from 3 points",category:"web",summary:"用鞋帶公式，由三個頂點坐標直接求三角形面積。",formula:"面積 = |x₁y₂+x₂y₃+x₃y₁−y₁x₂−y₂x₃−y₃x₁| / 2",code:`?→A:?→B:?→C:?→D:?→X:?→Y
Abs((C-A)×(Y-B)-(X-A)×(D-B))÷2◢`,inputs:["A,B = 第一點 (x₁,y₁)","C,D = 第二點 (x₂,y₂)","X,Y = 第三點 (x₃,y₃)"],outputs:["三角形面積"],usage:"依次輸入三個頂點的 x、y 坐標，最後按 EXE 讀取面積。",example:{input:"(2,3)、(4,5)、(3,7)",output:"3"},notes:["先取兩條差向量再算行列式，降低大共同平移造成的消去。","三點共線時面積為 0；輸入座標差仍須能在 15 位工作精度分辨。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","坐標幾何","三角形","鞋帶公式"],difficulty:"入門",source:{label:"WebCal · 三點求三角形面積",url:"https://webcal.freetzi.com/casio.fx-50FH/AreaOfThreePoints.htm"},test:{inputs:[2,3,4,5,3,7],expected:["3"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"web-normal",nameZh:"標準常態分佈概率",nameEn:"Standard normal probability",category:"web",summary:"輸入 z 值，輸出 P(0≤Z≤|z|)、上尾 P(Z≥z) 與下尾 P(Z≤z)，準確至約 7 位小數。",formula:"Abramowitz–Stegun 26.2.17 多項式近似",code:`?→A
1÷(1+.2316419Abs(A))→B
.5-.000000001e^(-.5A²)(127414795B-142248368B²+B³(710706870-726576013B+530702714B²))→Y
Y◢
A<0⇒-Y→Y
.5-Y◢
.5+Y◢`,inputs:["A = z 值（可為負數）"],outputs:["P(0≤Z≤|z|)","上尾概率 P(Z≥z)","下尾概率 P(Z≤z)"],usage:"輸入 z，連續按 EXE 讀取三個概率；負 z 會自動鏡像處理。",example:{input:"z=1",output:"0.341344741；0.158655259；0.841344741"},notes:["多項式近似的已測絕對誤差約 10⁻⁷；不是逐位 ROM 或實機證明。","首輸出仍是 P(0≤Z≤|z|)，負 z 只交換後兩個上下尾。極小尾可能捨入為 0，不承諾相對有效位。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","統計","常態分佈","概率"],difficulty:"中階",source:{label:"WebCal · 標準常態分佈概率（高精度版）",url:"https://webcal.freetzi.com/casio.fx-50FH/standardnormal_2.htm",note:"原程式 92 B；本地版保留六項係數，改用 Y 儲存面積以確保三個輸出正確。"},test:{inputs:[1],expected:["0.341344741","0.158655259","0.841344741"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"web-simpson",nameZh:"辛卜生定積分（ln x）",nameEn:"Simpson's rule ∫ln x",category:"web",summary:"以辛卜生 1/3 法則計算 ∫ ln x dx；區間數目必須為正偶數。",formula:"∫ₐᵇ f(x)dx ≈ h/3 [f₀+4f₁+2f₂+…+4fₙ₋₁+fₙ]，h=(b−a)/n",code:`Deg:0→M:?→A:?→B:?→C
(B-A)÷C→D
For 0→X To C
ln(A+XD)→Y
M+Y×(3-cos(180×X))→M
X²=X×C⇒M-Y→M
Next
DM÷3◢`,inputs:["A = 下限 a>0","B = 上限 b>0","C = 正偶數分段數 n"],outputs:["定積分近似值"],usage:"COMP 執行；程式設 DEG 並保留此角度設定。a,b>0，n 為正偶數；可反向或零寬積分。",example:{input:"a=1, b=2, n=10",output:"0.386293403"},notes:["更換函數必須以 A+X×D 為取樣點；例如 f(x)=x²，改為 (A+X×D)²→Y。X 只是整數索引。","辛卜生近似在急變或近奇點可能誤差很大；大 n 受執行預算限制。","只清 M，不清其他全部記憶；本程式改寫 A/B/C/D/X/Y/M，DEG 設定留存。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","數值積分","辛卜生","ln"],difficulty:"進階",source:{label:"WebCal · 辛卜生（森遜）法則定積分",url:"https://webcal.freetzi.com/casio.fx-50FH/simpson.htm",note:"依原程式改寫權重，修正端點重複計算，例題答案與原站一致。"},test:{inputs:[1,2,10],expected:["0.386293403"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"web-combine-sd",nameZh:"合併平均值與標準差",nameEn:"Combined mean & SD",category:"web",summary:"把多組已知 n、平均值、標準差合併為一組，輸出總平均值與標準差。",formula:"S=Σ[(nᵢ−A)sᵢ²+nᵢ(μᵢ−μ)²]；s=√(S/(N−A))，A=0 總體或 A=1 樣本",code:`0→X:0→Y:0→M:?→A
?→B
While B
?→C:?→D
If M=0:Then C→Y:D²×(B-A)→X:B→M
Else C-Y→C:X+D²×(B-A)+C²×M×(B÷(M+B))→X:Y+C×(B÷(M+B))→Y:M+B→M:IfEnd
?→B
WhileEnd
Y◢
√(X÷(M-A))◢`,inputs:["A = 0（總體標準差）或 1（樣本標準差）","B = 第一組數量 n₁；之後每組重複輸入 n、平均值、標準差","B = 0 表示輸入完畢"],outputs:["合併平均值","合併標準差（與 A 的選擇一致）"],usage:"先輸入 0 或 1 選擇標準差種類，再逐組輸入 n、平均值、標準差；最後輸入 0 結束。",example:{input:"A=0；30,80,15；40,70,10；50,60,8；0",output:"平均值 68.33333333；總體標準差 13.42158295"},notes:["用組間中央平方和合併，避免平方巨大共同平均。","A 只能是 0 或 1；每組 n 為正整數，s≥0，標準差種類一致。樣本單人組的 s 未定，請以 0 作組內平方和；總數 N>A 且至少一組。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","統計","標準差","合併數據"],difficulty:"進階",source:{label:"WebCal · 整合平均值及標準差",url:"https://webcal.freetzi.com/casio.fx-50FH/mean_deviation.htm"},test:{inputs:[0,30,80,15,40,70,10,50,60,8,0],expected:["68.33333333","13.42158295"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"web-quadratic-complex",nameZh:"二次方程（複數根）",nameEn:"Quadratic with complex roots",category:"web",summary:"先輸出實部，再輸出虛部大小；Δ<0 時兩根為實部 ± 虛部 i。",formula:"Δ=b²−4ac；u=−b/(2a)，v=√|Δ|/(2|a|)；Δ<0 時 u±vi，Δ≥0 時 u±v",code:`?→A:?→B:?→C
-B÷(2A)◢
√(Abs(B²-4AC))÷(2Abs(A))◢`,inputs:["A = a","B = b","C = c"],outputs:["實部 −b/2a","虛部大小 √|Δ|/2a"],usage:"輸入 a、b、c，先讀實部，再讀虛部大小；兩根為實部 ± 虛部 i。",example:{input:"x²+2x+5=0",output:"實部 −1；虛部 2（根為 −1±2i）"},notes:["a≠0；先判 Δ，負才配 i，非負為兩實根。第二輸出是非負根式大小，分母須 2|a|。","Δ<0 時第二個輸出是虛部大小，不是負數。","Δ≥0 時兩根為實部 ± 第二個輸出，仍可用此程式。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","二次方程","複數根","判別式"],difficulty:"入門",source:{label:"WebCal · 一元二次方程（複數根版本）",url:"https://webcal.freetzi.com/casio.fx-50FH/quadratic3.htm",note:"取原站複數根程式的核心，簡化為實部／虛部兩個輸出，避免依賴 CMPLX 模式。"},test:{inputs:[1,2,5],expected:["-1","2"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"web-sphere",nameZh:"球體表面積與體積",nameEn:"Sphere area & volume",category:"web",summary:"輸入半徑，輸出球體表面積與體積。",formula:"A=4πr²，V=4πr³/3",code:`?→A
4πA²◢
4πA³÷3◢`,inputs:["A = 半徑 r（r>0）"],outputs:["表面積 4πr²","體積 4πr³/3"],usage:"輸入半徑，先讀表面積，再按 EXE 讀體積。",example:{input:"r=5",output:"表面積 314.159265；體積 523.598776"},notes:["此為 WebCal 球體程式的直接計算版本，省略「已知面積或體積反求半徑」的分支。","r≤0 不符合幾何意義。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["幾何","球體","表面積","體積"],difficulty:"入門",source:{label:"WebCal · 球體計算",url:"https://webcal.freetzi.com/casio.fx-50FH/sphere.htm",note:"保留原站核心公式，簡化為已知半徑的直接計算。"},test:{inputs:[5],expected:["314.159265","523.598776"],tolerance:1e-6},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"web-sector",nameZh:"扇形弧長與面積",nameEn:"Sector arc & area",category:"web",summary:"輸入半徑與圓心角（度），輸出弧長與扇形面積。",formula:"s=rθπ/180，A=r²θπ/360",code:`?→A:?→B
ABπ÷180◢
ABπA÷360◢`,inputs:["A = 半徑 r","B = 圓心角 θ（度）"],outputs:["弧長 s","扇形面積 A"],usage:"輸入半徑與圓心角（以度為單位），先讀弧長再讀面積。",example:{input:"r=25, θ=216°",output:"弧長 94.24777961；面積 1178.097245"},notes:["角度以度為單位，與計算機 DEG/RAD 設定無關。","θ=360° 時就是整個圓。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["幾何","扇形","弧長","面積"],difficulty:"入門",source:{label:"WebCal · 扇形計算",url:"https://webcal.freetzi.com/casio.fx-50FH/Sector.htm",note:"保留原站核心公式，簡化為已知半徑及圓心角的直接計算。"},test:{inputs:[25,216],expected:["94.24777961","1178.097245"],tolerance:1e-6},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},{id:"web-det3",nameZh:"三階行列式",nameEn:"3×3 determinant",category:"web",summary:"輸入 3×3 矩陣的九個元素，用對角線法則輸出 det(A)。",formula:"det = aei+bfg+cdh−ceg−bdi−afh",code:"?→A:?→B:?→C:?→D:?→X:?→Y:B×Y-C×X→M:C×D-A×Y→Y:A×X-B×D→A:?→B:?→C:?→D:M×B+Y×C+A×D◢",inputs:["A,B,C = 第一行 a,b,c","D,X,Y = 第二行 d,e,f","B,C,D = 第三行 g,h,i（重用記憶）"],outputs:["三階行列式 det(A)"],usage:"按行輸入九個元素：a、b、c、d、e、f、g、h、i，最後讀取行列式。",example:{input:"[[1,2,3],[0,1,4],[5,6,0]]",output:"1"},notes:["只用 A/B/C/D/X/Y/M；前兩行先化為三個餘因子，再輸入第三行。","接近奇異矩陣時會有消去誤差；顯示 0 不能證明不可逆，須縮放或更高精度覆核。","容量數字一律為 DualCalc 估算；390／680 B 為最多四槽共享總量，不是真機逐 token 實測。","驗證界線：15 位工作精度；無實體裝置驗證。fx-50FH II 完整精確型號指南未核實，不能由容量或一般樣本宣稱相容。","以 COMP 執行；網頁換行抄入實機時須用 : 分隔，◢ 為明示輸出暫停。未明列的域外輸入不作正確性承諾。"],tags:["DSE","矩陣","行列式","3×3"],difficulty:"中階",source:{label:"WebCal · 三階矩陣行列式",url:"https://webcal.freetzi.com/casio.fx-50FH/determinant.htm",note:"改寫成 COMP 模式可直接輸入的九變數版本，不依賴 REG 統計變數。"},test:{inputs:[1,2,3,0,1,4,5,6,0],expected:["1"]},runMode:"COMP",status:"repaired",compatibility:{"fx-3650PII":"handbook-supported","fx-50FHII":"pending"}},i,u];export{x as P,r as a,l as b,d as c,m as d,f as e,c as p};
