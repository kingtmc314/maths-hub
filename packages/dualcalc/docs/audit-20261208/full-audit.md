# DualCalc 完整審計：兩款精確 Casio 型號、55 個程式與 8 項功能

**判定：目前不能宣稱「fx-50FH II 與 fx-3650P II 完全一致」或「55 個程式全部正確」。** 55 項程式及 8 項功能均已完成獨立審核，63 項都有差異；沒有失敗或缺失代理。一般樣本與許多正常案例通過，卻存在共用引擎錯誤、原碼實機語法阻塞、個別算法缺陷，以及不可越過的精確型號證據缺口。

本報告於 **2026-12-08 香港時間**整理，目錄名稱沿用 `20261207`。基準本地 HEAD：`83946aa701de7bd3031a82b1e927a9ab019b67b8`。本次只合成既有 item results／報告及基線，**沒有重新研究、重跑任何 item audit、修改應用程式、操作 Git 或發布**。所有修法是建議或既有測試內候選，並非已修復产品。

## 1. 結果與證據必須分層

| 層級 | 可以說甚麼 | 不可以說甚麼 |
|---|---|---|
| 基線樣本 | 現有check、8個Vitest、library、UI/menu/smoke均綠；55/55單樣本通過 | 不能推論全部輸入、兩型號語法、錯誤／Ans／LCD／執行時序正確 |
| 獨立數學 oracle | BigInt/Fraction/Decimal/erf等可驗證公式、有效域、消去誤差及正常向量 | 高精度答案不是Casio ROM逐位輸出；15位工作精度本身不是bug |
| 精確 fx-3650P II 官方指南 | 變數、命令、域、模式、優先序及已引用按鍵規則有文檔支持 | 手冊推導不是實體機親測；未列命令不能虛構具體硬體錯誤畫面 |
| 精確 fx-50FH II 產品頁 | 680 bytes、四程式區、23公式、40常數、:/◢ | 不能證明全部指令、E/F、優先序、常數版本、token byte與數值/錯誤細則 |
| 官方 PLUS／50F II 比較指南 | 可列「比較目錄不符」和待核假設 | 不能改名當fx-50FH II手冊或默認韌體相同 |
| 本地Calculator／既有公開瀏覽 | 可證明軟件狀態、畫布、按鍵、崩潰及I/O缺陷；key-display曾實際觀察公開頁面 | 兩個軟件model標籤不是兩部硬體；公开bundle的Git SHA尚未核實 |

**硬體驗證：0 項。** 精確 fx-50FH II 完整手冊未核實，英／中封面出版碼僅從第三方照片讀到（RJA528154-001V01／RJA528155-001V01），不證明內頁。維護、CAPTCHA和已試URL的404都是取得阻塞，不是手冊不存在的證明。產品頁「七／九變數」互相矛盾，不能擅自選一項。

### 為何原有全部綠色不夠

既有 `library-test.ts` 每程式只有一個sample，固定generic COMP／DEG／DEC上下文，且沒有完整的model能力/ParseOptions；既有型號管道顯示50FH 55個sample、3650 53個sample，另外2個被容量估算／models排除。它會接受不存在於3650的E/F或沒有手冊支持的Int/Stop/RanInt#。只收print的測試亦漏掉最後done覆蓋答案、無限期EXE等待、錯誤狀態及真正畫布把答案藏起。

勿把所有item的檢查數相加算「總成功率」：某些是向量、某些是重複角度/記憶/解析組合或assertion；exit0有時代表已成功記錄／斷言已知缺陷，exit1有時是刻意差異回報，不是代理失敗。

## 2. 去重後的共享根因與最小修正

**先做以下小型共用補丁，再動個別程式。** 次序是能力入口 → 真正求值／記憶提交 → 輸出和格式 → 安全預算／文法與編輯。不要在55個程式逐一塞Stop、改公式隱藏溢位，或提高全引擎精度追高精度oracle。P0代表阻止「全部正確／真機一致」交付；P1是仍須完成的功能驗收，並不表示可跳過。

### S01 · P0 · 精確型號能力與相容性驗證

讓所有EvalContext與program context傳入model、有效runMode及capabilities；同一validator覆蓋鍵盤、文字、Library/Studio、save、run、公式。3650一般变量A/B/C/D/X/Y另M，合法runMode五種；Int/Stop/RanInt#等不得冒充已核實命令。50FH僅填已證資訊，未知顯示待核實，不套PLUS。capacityFit與realMachineCompatibility必須拆開。

**位置：** `shared/programs.ts:79–85；engine/types.ts、tokenizer、calculator.saveProgram/buildContext/evaluator`。

**最小回歸／界線：** 依3650手冊拒絕E/F與未支持函數；50FH原生微積分依既有任務/hasCalculus:false阻擋所有入口，但普通算術自寫積分不封鎖。

### S02 · P0 · 真正Math ERROR與每一步範圍／函數域

建立model/mode數值策略。3650輸入、每個使用者可觀察AST結果、函數域及最終值必須有限且合法，越界throw CalcError，不能由formatter回Math ERROR字串。先上溢與已核實factorial≤69、平方/根、0^0、三角角度域；下溢與上限捨入端點另校準。COMP負底數冪依精確有理指數保留合法奇分母實根，禁止複數主值；一般CMPLX ^/√限制不可破壞合法postfix平方/立方/倒數。

**位置：** `engine/complex.ts、numeric.ts、evaluator.ts、calculator.ts:928–985,2093–2105`。

**最小回歸／界線：** 保留Math ERROR時機和此前合法輸出；錯誤值不得寫Ans/result/history。先去cPow末輪無用base²或將私有算法暫存與使用者AST節點分離，避免合法B¹=1e50或X³=1e90被無用平方誤拒。

### S03 · P0 · Ans、M及變數單一同步與原子提交

每個成功statement boundary（prompt、assignment、expr/print、relation）更新ctx.Ans並callback同步state.Ans；不得在expression子樹中途更新。提示值先驗證再寫入，錯誤保留最後成功Ans。M採canonical store；ClrMemory原地清原variables物件或用read/write callbacks，避免context失效。

**位置：** `runner.ts:69–98；calculator.buildContext/resumeRun/memoryAdd/ClrMemory`。

**最小回歸／界線：** 3:Ans+1→4；?→A:A²◢:Ans²輸入3→9,81；weighted零分母後Ans為最後D；median的3,Ans,2→3；ClrMemory後外部A=5；STO M真正清M。

### S04 · P0 · 程式輸出／完成／失敗狀態與真正LCD

事件分prompt、explicit ◢ pause、terminal-result、completed/failed/aborted；保存source位置。◢時LCD顯數值、prompt時顯輸入，不用P1 RUN覆蓋答案。done不可用隱藏賦值蓋掉最後宣告輸出；無◢普通末式仍需顯結果。新run清舊error，失敗不能綠色已完成。

**位置：** `runner events；calculator.advanceRun/finishRun；Studio；Display.tsx:250–259`。

**最小回歸／界線：** factor84完成保留7而非1；fib6保留5而非13；123◢及prompt42真正畫布可見；普通末式完成不額外宣称硬體◢暫停，終端實機時序另核。

### S05 · P0 · 數值格式、有效位數、分數符號及Rnd

移除Norm按字元slice(0,11)及畫布靜默裁尾數；十位有效位不因符號/前導0/小數點減少。FIX保留指定尾零；SCI n有效位、0=10、進位重正規化；負真分數保留sign。EvalContext帶display/digits，Rnd分FIX/SCI/NORM。numeric cells/sign/exponent與視覺寬度分開。

**位置：** `numeric.ts:116–180,248–298,330–332；evaluator Rnd；LcdCanvas layout`。

**最小回歸／界線：** 0.2236067977、0.09502547354及−1/2；FIX3=400.000；SCI3 9.999→1.00e1；Fix2:Rnd(1/3)×3=.99。LCD過長回退形式待硬體核，不可靜默切數。

### S06 · P0 · 共用parser與科學數值的最小正確性修補

Ran#保持args=[]，移除虛構0，這是骰子/猜數字真機改寫前置；3650 nPr/nCr低於省略乘法、高於普通乘除，and高於or/xor/xnor。雙參數log底數在前、真數在後；單參數log用Decimal原生對數後15位捨入。3650 π/e用手冊Decimal字串，不改成現代值或調高全引擎精度。

**位置：** `parser.ts:57–181,309–310；evaluator.ts:290–298；numeric profile`。

**最小回歸／界線：** 裸Ran#、100Ran#、1000Ran#；log(2,16)=4；a=1.000000001,b=10對數案例；10 nCr2(2+1)=210；1 or10 and0=1；π/e差值0。

### S07 · P0 · watchdog不是Casio Memory ERROR

保留分批tick、取消、有限預算與安全保護；累積200000步限制標模擬器預算耗盡，可續跑/配置，不冒充實機記憶耗盡。效能問題另由個別算法改善，不只無限調高cap，也不得刪保護。

**位置：** `runner.ts:26–32,104–119；run cancellation/status`。

**最小回歸／界線：** gcd/lcm66666與66667；factor99991/199982；prime9999999967/9998200081；有效但慢與無效不收斂分開。

### S08 · P0 · 嚴格程式文法、Setup、編輯模式及抄錄

3650要求Then、To/Next、有效prompt、0…9整數labels及存在Lbl，缺label為Syntax ERROR；IfEnd省略不一律報錯。◢作statement modifier/分隔；補FreqOn/Off、Dec/Hex/Bin/Oct、DT、M+/M−；setup callbacks同步angle/display，Fix0…9。新槽先選runMode，既存保存保留mode；真機改mode需delete/new。建立單一editor draft；copy/PDF提供canonical冒號token流，多行僅排版。

**位置：** `program/parser/runner/bytecode；Studio/Library/PDF/Guide`。

**最小回歸／界線：** 官方?→A:A×2.54應對照010fixture，目前9不能認證；UI/註解全標估算，不能硬說published token lengths。共享390/680總容量仍正確；canonical不得替◢亂加暫停。

### S09 · P1 · 模式／修飾鍵與操作狀態機

model+effective mode+editor+modifier統一實鍵resolver。3650 ALPHA0=X、ALPHAln=e、CMPLX ENG=i、BASE直接radix/A–F/LOGIC；pending STO/RCL按physical key識別，STO先求待算式。SHIFT9 CLR、SHIFTDEL INS；REPLAY字元內/歷史/錯誤定位、EXE确认/AC取消、All完整reset；換model終止舊generator/FMLA並清pending/continuation。結果fraction/DMS/DRG/ENG與新輸入分離。

**位置：** `keypad.ts；calculator.press/Replay/STO/RCL/CLR/model switch；Display`。

**最小回歸／界線：** 保留兩張原機身照片；合法BASE字母/DEL不得DecimalError；OFF零painted pixels及P2–P4指示符；複數一次格式覆寫與Re/Im新結果重設。

### S10 · P1 · SD／REG完整資料與預測流程

實作樣本/頻率UP/DOWN瀏覽、EXE原位編輯與CL整列刪；SD分頁、REG VAR/MINMAX/TYPE、Quad c與雙xHat、minY/maxY。預測命令綁左運算元而非舊Ans。TYPE保資料，真正mode change才清；DT頂層分隔、合法域/退化/NaN逐請求報錯，SD DT同步Ans。

**位置：** `statistics/menus/DT/fit；calculator/evaluator`。

**最小回歸／界線：** 官方同11列Lin→Log及350ŷ；4ŷ=14；單樣本sx與非法Log/Inv真正Math ERROR；合法n/Σx不因fit失敗被封。Freq完整域/REG DT Ans值待核。

### S11 · P1 · 原生微積分能力／模式／AST限制與收斂

3650仅COMP/COMP runMode；50FH依任務能力禁原生calculus。評估前遞迴AST檢查所有參數巢狀∫/d/dx、f中的Pol/Rec。積分深度或工作量耗盡不得回部分成功；微分tol不是一次h，需受限調整與誤差判斷；统一Time Out Error。

**位置：** `evaluator calculus、Calculator mode/context/key workflows`。

**最小回歸／界線：** 官方∫ln(X),1,e及微分sin流程；禁止模式/巢狀不能繞過；∫1/√X達tol或失敗，∫1/X²不得有限成功，d/dx((X−10)³+X,10)=1或合理收斂錯誤。

### S12 · P1 · FMLA／CONST：內部缺陷先修、目錄規格待核

先修獨立確定軟件不变量：換到3650/非COMP取消formulaRun並再guard；CONST原子symbol token不可黏digit/DEL改指數；gas R單一version source。公式記憶/重跑/LOOK/主結果/domain與13條物理量修正须依exact50FH補證，現僅比較指南支持。

**位置：** `formulas.ts/constants.ts；formulaRun/constant insertion/transition`。

**最小回歸／界線：** 2c0=599584916、DEL整粒const；3650無FMLA/CONST。40表值已符合PLUS 2000 CODATA但非exact50FH；不得盲改2010或modern。

### 最小前置補丁的具體界線

1. 先打通 `model/effective runMode/capabilities/display` context及共享validator；不要一開始重寫55條。未知機型規則回「未核實」，不要虛構profile。
2. 在 `cPow` 範圍檢查前先消除無用末輪平方；在使用者語義節點檢查中間值。實作已核3650上溢/函數域與真正CalcError，預留未核下溢。同步修Ran# args=[]、錯誤log與優先序。
3. 用單一memory/callback把statement Ans、M及ClrMemory更新原子同步；值驗證成功才提交，失敗值不得入歷史。
4. 修真實LCD的prompt/◢可見內容、明確terminal statuses和formatter/Rnd；保留無◢末式顯示功能，不以隱藏賦值改最后答案。
5. 保留可取消安全預算，別冒稱Memory ERROR；做strict grammar/runMode保存、canonical匯出和容量估算標示。
6. 以上完成才改個別算法／文案；S09–S12仍按按鍵、統計、微積分、FMLA功能批次完成。這些不是新增研究，驗收執行須由後續主流程另行進行。

### 容量結論必須立即改口

**390 B／680 B都是全機最多四區共享總容量，不是每區容量。** 既有多槽加總、替換釋放及拒絕方向測試通過；但byte estimator已把3650官方 `?→A:A×2.54` 的010例算成9，故不能當精確硬體容量閘門。沒有完整token表，不可用字串長度、UTF-8、一token一byte猜測，也不能從此單例推出牛頓法必為65B。391B「只差1B所以3650必放不下」及466B等只能寫DualCalc估算；現有models排除不應無證据改成相容。99-byte expression input與program容量是不同規則。

## 3. 個別程式優先修正：不是共享問題的重複票

### P0：有效輸入／輸出契約已被反例推翻

- **dat-doy**：平年與非400倍數世紀年被當閏年；2023-03-01得61而非60，每模型774/1154合法日期錯。數學一行補丁仍含Int，不能宣稱已真機相容；無Int候選每機1154/1154通過。
- **calc-trapezoid**：浮點座標For漏末段，A=1,n=6只計5段，0.196759259而非73/216；零上限被Step0錯拒。整數索引候選100/100通過，不用迴圈終點容差遮掩。
- **web-normal**：z=−1上下尾顛倒；加A<0⇒-Y→Y的候選34/34符合既定絕對誤差。
- **fin-loan**：合法零利率沒有P/(12n)分支，36次零息案例全部Math ERROR；除零引擎本身沒錯。
- **eq-cubic-full**：固定30次牛頓未驗收斂即合成全解，1↔0循環、巨大根、三重根都可失敗；已是重根先0/0；一次根不◢、降階跌入三次尾段；導數Δ=0不是兩極值。不能只增迭代數；需根驗證、受保護迭代及分支結尾。
- **sta-mean／sta-reg／web-combine-sd**：原始平方和相减在正常大共同偏移的小變異資料上SD=0、m/c/r錯或Math ERROR。改中心化/Welford，不能僅把負variance夾0。sta-reg還須七個可用記憶位置重設計。
- **web-triangle-area**：平移1e8的单位直角三角形面積0.5變0；合併X/Y改名與差向量行列式，已測123/123非範圍例通過。

### P1：語法可攜、精度工作域及文案修正

3650 E/F阻塞的7項是eq-linear2、sta-reg、fun-fib、web-triangle-area、web-det3、eq-cubic-full、date-shift（最後2项本來已排除）。簡單E/F→X/Y只適用沒有衝突的程式；其餘須七位置重設計。**特別更正fun-fib候選仍使用E，不能直接宣稱3650相容**：可再改用已核且不衝突的X或Y，並重新验证。

Int無手冊支持的7項是nth-prime、nth-factor、nth-reverse、dat-leap、dat-dow、dat-doy、date-shift；Stop的6項是nth-prime、nth-factor、calc-bisect、dat-leap、fun-fib、date-shift；RanInt#的2項是fun-guess/fun-dice。**If/For/While/Break在3650明確支持，不可誤報結構式指令不支持。** Rnd不是floor，直接改Rnd或Intg不成立。

局部數值穩定性：eq-quadratic採q法保小根；geo-heron採排序因式；tri-cosine半角式保小角；nth-lcm先除gcd再乘、factor試除平方界；eq-line/tri-sine局部換序可減溢位但不能替代引擎錯誤規則。calc-newton相鄰差非根誤差；calc-bisect30次僅理想絕對界W/2³¹；calc-derivative固定h會消失。這些是算法／支持工作域問題，**不是已證明真機會給高精度oracle那個值**。

說明的直接錯誤：geo-cone圓柱應刪÷3而非改×3；web-simpson換函數必用取樣點A+XD而不是索引X；dat-dow公式漏floor；web-combine-sd公式只列樣本而不列A=0；web-quadratic-complex負a的「大小」需2Abs(A)，且要判Δ才知實/複根；fin-change負舊值不能仍稱正=增加；tri-cosine/tri-area「度」與RAD/GRA承襲合約不一致。幾何域外的代數結果及已說明的除零Math ERROR，不能一概算程式公式bug。

## 4. 全部 55 個程式狀態（無省略）

下表每項都有獨立item report，審核狀態均為 `differences-found`。表中「普通通過」只描述已測範圍；55項**都沒有實體機驗證**，50FH的「待核」是證據阻塞，不是代理失敗。共享代碼只列本項已報根因，S04真正LCD等普遍性根因仍適用全庫流程。

| # | 程式／詳細報告 | 已測數學／契約狀態 | fx-3650P II 原碼狀態 | fx-50FH II | 共享／個別最低修法 |
|---:|---|---|---|---|---|
| 1 | [eq-quadratic · 一元二次方程（實根）](items/eq-quadratic.md) | 一般案例通過；合法尺度小根可消失 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；Δ≥0改穩定q公式，按b符號保留根順序，特判q=0；勿提高整個引擎精度。 |
| 2 | [eq-linear2 · 二元一次聯立方程（Cramer）](items/eq-linear2.md) | Cramer數學通過；原碼3650變數阻塞 | 原碼手冊相容阻塞：E/F不在3650已核實變數集 | 待核 | S01, S02；所有E→X、F→Y並改輸入說明；18組候選正常／退化案例已通過。 |
| 3 | [eq-vertex · 拋物線頂點與判別式](items/eq-vertex.md) | 240/240正常數學；上溢／完成暫停有差異 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S04；補a≠0及一次／常數函數不處理；普通終端結果不得被當成額外◢，實機終端時序仍待核。 |
| 4 | [eq-exp · 指數方程 aˣ = b](items/eq-exp.md) | 20/24合法向量符合；近1有4組精度差異 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S06, S08；公式不改；修共用Decimal對數、補canonical冒號抄錄版。 |
| 5 | [eq-line · 兩點求直線方程](items/eq-line.md) | 正常2652/2652；原式有可避免中間溢位 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；截距改B-A×((D-B)÷(C-A))；大數正負案例候選4/4通過。 |
| 6 | [alg-horner · 三次多項式求值（Horner）](items/alg-horner.md) | 438/438符合15位Horner參照；漏範圍錯誤 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；保留Horner；補每步合法範圍說明，不將根附近有限精度0當新bug。 |
| 7 | [alg-ncr · 二項式係數 nCr](items/alg-ncr.md) | 0≤r≤n≤69共4970組通過 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S08；明示整數0≤r≤n≤69及canonical冒號版；若改原生nCr，重定義有效域並重測。 |
| 8 | [alg-ap · 等差數列第 n 項與和](items/alg-ap.md) | 252/252正常案例；中間溢位漏報 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S08；公式不需改；?→C後補原生分隔符，明示n正整數及中間範圍。 |
| 9 | [alg-gp · 等比數列第 n 項與和](items/alg-gp.md) | 正常数列通過；r=0,n=1原式含0^0 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；n=1分支直接回首項和和以避0^0；明示n正整數；r=1已文件化錯誤不列新bug。 |
| 10 | [alg-abs · 絕對值方程 |ax+b|=c](items/alg-abs.md) | 72/72有效域數學及殘差通過 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；明示a≠0、c≥0；a=0另判／b／=c，相等全實數、否則無解，現短程式不處理。 |
| 11 | [nth-gcd · 最大公因數（輾轉相減）](items/nth-gcd.md) | 503/513有效測試成功；10次watchdog失敗 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S07；保留可取消分段執行，不冒稱Memory ERROR；66666/66667及交換輸入回歸。 |
| 12 | [nth-lcm · 最小公倍數](items/nth-lcm.md) | 小數對網格通過；合法五位數可超預算 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S07；批次倍增相減改善效率；先求gcd，再(原a÷gcd)×原b，不能先算ab；補暫存與範圍。 |
| 13 | [nth-prime · 質數檢查](items/nth-prime.md) | 2094/2098整數／狀態符合；原码語法阻塞 | 原碼手冊相容阻塞：Int無3650手冊可輸入支持；Stop無3650手冊命令支持 | 待核 | S01, S07；Stop→Goto9+尾Lbl9；Int改手冊支持的整除算法，須重驗大值效能。 |
| 14 | [nth-factor · 質因數分解](items/nth-factor.md) | 470/476合法因數測試成功；完成畫面錯為1 | 原碼手冊相容阻塞：Int無3650手冊可輸入支持；Stop無3650手冊命令支持 | 待核 | S01, S04, S07；去Int／Stop；試除至B²>A則輸出剩餘A、用Break；不能讓完成中間商1覆蓋因數。 |
| 15 | [nth-reverse · 反轉整數位](items/nth-reverse.md) | 1028精確案例通過；3個16位輸入錯值 | 原碼手冊相容阻塞：Int無3650手冊可輸入支持 | 待核 | S01；以位權提取重寫Int；先保守限0≤A≤9999999999並阻止超限；不以Rnd直接代Int。 |
| 16 | [geo-circle · 圓面積與周長](items/geo-circle.md) | 78組正常runner通過；上溢仍輸出周長 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S06；保留公式；補r≥0、零退化；π依3650手冊定值，50FH定值待核。 |
| 17 | [geo-heron · 海倫公式三角形面積](items/geo-heron.md) | 普通／排列通過；極瘦合法三角形誤差100% | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；排序後穩定因式海倫公式或明示尺度限制；正邊與嚴格三角不等式，等號退化可回0。 |
| 18 | [geo-pythag · 畢氏定理求斜邊](items/geo-pythag.md) | 普通raw正確；溢位及Norm顯示失敗 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S05, S08；保留畢氏原式；修formatter及canonical抄錄；不要用hypot抹去原碼應有錯誤。 |
| 19 | [geo-cone · 圓錐體積](items/geo-cone.md) | 96正常組合通過；圓柱附註錯 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S06；附註改刪去÷3即圓柱，而非改×3；補同單位、r/h非負及立方單位。 |
| 20 | [geo-distance · 兩點距離與中點](items/geo-distance.md) | 228/228有效案例；42次3650範圍不同 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；公式保留；補COMP、實數座標及每一步須合法。 |
| 21 | [tri-sine · 正弦定理求邊](items/tri-sine.md) | 普通三角形／三單位公式通過 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；明示a>0、兩內角>0及和小於半周；可改A×sin(C)÷sin(B)避已測提前溢位，但非全域解。 |
| 22 | [tri-cosine · 餘弦定理求邊](items/tri-cosine.md) | 普通通過；RAD/GRA度合約、小角消去失敗 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；明示先COMP/DEG或加Deg並交代全域副作用；穩定半角式√((A-B)²+4ABsin(C÷2)²)。 |
| 23 | [tri-area · 兩邊夾角三角形面積](items/tri-area.md) | 52數值合約通過；度標示與SETUP矛盾 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；C改單位依SETUP、範例先Deg；補正邊與內角域，勿任意截斷小角正弦。 |
| 24 | [tri-angle · 直角三角形求角](items/tri-angle.md) | 112/115檢查通過；3中間商溢位差異 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；補A/B>0、B=0錯誤、Rad/Gra單位及非atan2；公式不改。 |
| 25 | [sta-mean · 平均數與樣本標準差](items/sta-mean.md) | 正常通過；大偏移SD可0或Math ERROR | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；改Welford中央平方和；不能負變異數直接夾0；拒絕非正／非整數n，註明新增Y/M覆寫。 |
| 26 | [sta-reg · 線性回歸 y=mx+c](items/sta-reg.md) | 正常回歸通過；大偏移m/c/r嚴重錯 | 原碼手冊相容阻塞：E/F不在3650已核實變數集 | 待核 | S01, S02；七記憶位置穩定中心共變異數重設計，或官方REG/DT/S-VAR；整數n≥2、變異條件與常數y的r未定。 |
| 27 | [sta-binomial · 二項分布概率](items/sta-binomial.md) | 一般PMF raw正確；端點原式0^0 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S05；先處理n=0,p=0,p=1；明示0≤k≤n≤69或另改括號nCr並重測有效域。 |
| 28 | [sta-weighted · 加權平均](items/sta-weighted.md) | 168次公式／零分母符合；錯誤後Ans過舊 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S03；不改加權平均公式；修提示及錯誤路徑Ans同步，保留最後成功輸入而非舊Ans。 |
| 29 | [sta-median3 · 三數中位數](items/sta-median3.md) | 1038/1038純數值排序；Ans輸入有錯 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S03；不改排序；提示提交同步Ans，寫入記憶前檢查非法值。 |
| 30 | [fin-compound · 複利本利和](items/fin-compound.md) | 正常通過；0^0／COMP負底數冪／範圍錯 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；補COMP、固定利率無現金流與年期域；零年期若要回本金須明訂分支，不把0^0當1。 |
| 31 | [fin-simple · 單利本利和](items/fin-simple.md) | 150次正常通過；中間／最終溢位錯 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S08；保留單利公式；補完整冒號抄錄版及支持的財務／代數延伸域。 |
| 32 | [fin-loan · 每月供款（等額本息）](items/fin-loan.md) | 156正常案例通過；36次合法零息失敗 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；B/C轉換後B=0分支輸出A÷C；補n>0、整數月數、期末月供及名義年率。 |
| 33 | [fin-change · 百分數變化](items/fin-change.md) | 240正常、24除零通過；負舊值文案相反 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；正結果=增加僅在舊值>0成立；負舊值方向相反，不偷偷改Abs(A)。 |
| 34 | [calc-newton · 牛頓法求立方根](items/calc-newton.md) | 正常通過；6近零誤差承諾失敗 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S08；A=0直接回0；相鄰迭代差不是根誤差，改文案或用有效誤差界；可改(2X+A÷X²)÷3。 |
| 35 | [calc-bisect · 二分法解 x³=A](items/calc-bisect.md) | 普通二分通過；固定30次不保證9位 | 原碼手冊相容阻塞：Stop無3650手冊命令支持 | 待核 | S01, S02；精確命中X→B:X→C:Break後共同輸出，去Stop；改W/2³¹理想絕對誤差聲明或自適應收斂。 |
| 36 | [calc-trapezoid · 梯形法數值積分 ∫x²](items/calc-trapezoid.md) | n=1…40有12個漏末段；零上限錯拒 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；整數索引For0→X To B-1、樣點XD與(X+1)D，固定B段；候選100/100通過，同時解決A=0。 |
| 37 | [calc-derivative · 中央差分求導數](items/calc-derivative.md) | 固定中央差分參照全符；大X失真50%／100% | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；保留教學近似；讓首輸入真正作h或刪預留提示，檢查X±h增量，明示3X²+h²偏差與工作域。 |
| 38 | [dat-leap · 閏年判斷](items/dat-leap.md) | 1000…9999兩解析各9000/9000通過 | 原碼手冊相容阻塞：Int無3650手冊可輸入支持；Stop無3650手冊命令支持 | 待核 | S01；採無Int／Stop餘400、世紀、餘4方案；四位年份候選9000/9000，最多51圈、覆寫B。 |
| 39 | [dat-dow · 日期轉星期（Zeller）](items/dat-dow.md) | 9648有效正年份日期數學通過 | 原碼手冊相容阻塞：Int無3650手冊可輸入支持 | 待核 | S01；移除Int，以經核實Fix0/Rnd+比較修正floor或其他方案；公式補三個floor；限定有效整數公曆日期。 |
| 40 | [dat-doy · 一年中的第幾天](items/dat-doy.md) | 每模型1154有效日期僅380通過、774失敗 | 原碼手冊相容阻塞：Int無3650手冊可輸入支持 | 待核 | S01；修百年條件A-100 Int(A÷100)=0⇒0→X僅為數學補丁；最終用無Int候選，每機1154/1154通過。 |
| 41 | [fun-guess · 猜數字（1–100）](items/fun-guess.md) | 114原版案例全通過；真機Ran#修法被parser阻塞 | 原碼手冊相容阻塞：RanInt#無3650手冊可輸入支持 | 待核 | S01, S06, S07；改手冊無引數Ran#映射1…100；先修假引數；1000來源映射只在測試AST修正後驗算，非完整候選產品成功。 |
| 42 | [fun-dice · 擲骰子（1–6）](items/fun-dice.md) | 6000區間點及1000三位小數映射吻合 | 原碼手冊相容阻塞：RanInt#無3650手冊可輸入支持 | 待核 | S01, S04, S06；以Ran#拒絕996…999、六區間各166值；先修arity；文案每次RUN重擲或明示◢迴圈/停止。 |
| 43 | [fun-table · 乘數表](items/fun-table.md) | 普通十項乘法raw通過；小數LCD／超限停止錯 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S05；保留乘數表；補完整十項安全乘數範圍，修formatter及真正停止。 |
| 44 | [fun-fib · 費氏數列首 n 項](items/fun-fib.md) | 普通遞推通過；完成值/不必要未來項錯 | 原碼手冊相容阻塞：E/F不在3650已核實變數集；Stop無3650手冊命令支持 | 待核 | S01, S02, S04；去Stop且只更新仍需項，避免E並採七位置；已測候選含E需再改名／證明；修後輸出可至481，原安全完成≤479。 |
| 45 | [web-circle · 圓心與半徑（一般式）](items/web-circle.md) | 204正常、48已文件化錯誤通過 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；保留Abs半徑與公式；中間域防護，點圓不是新bug。 |
| 46 | [web-triangle-area · 三點求三角形面積](items/web-triangle-area.md) | 普通通過；平移1e8的面積0.5算0 | 原碼手冊相容阻塞：E/F不在3650已核實變數集 | 待核 | S01, S02；E/F→X/Y並改Abs((C-A)(Y-B)-(X-A)(D-B))÷2；候選123/123非範圍案例通過。 |
| 47 | [web-normal · 標準常態分佈概率](items/web-normal.md) | 正z近似通過；負z兩尾顛倒 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；Y◢後加A<0⇒-Y→Y；34/34候選符合1e-7絕對誤差；極小尾不承諾相對有效位。 |
| 48 | [web-simpson · 辛卜生定積分（ln x）](items/web-simpson.md) | 14正常／邊界兩解析吻合Simpson參照 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；函數更換樣点是A+XD不是索引X；例x²用(A+XD)²→Y；補b>0及既有DEG前提。 |
| 49 | [web-combine-sd · 合併平均值與標準差](items/web-combine-sd.md) | 普通通過；大均值小變異錯0 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；七記憶組間中央平方和合併；候選25/25；formula以n_i−A,N−A並列總體/樣本。 |
| 50 | [web-quadratic-complex · 二次方程（複數根）](items/web-quadratic-complex.md) | 138/138有符號根式；負a大小契約錯 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02, S08；分母2Abs(A)、公式2／a／；明示a≠0且自行判Δ：負用i、非負實根；補原生冒號。 |
| 51 | [web-sphere · 球體表面積與體積](items/web-sphere.md) | 普通通過；可表示體積仍中間溢位 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；保留已明订半徑直接計算範圍，不把反求半徑省略當缺陷；禁止FIX/SCI繞過range guard。 |
| 52 | [web-sector · 扇形弧長與面積](items/web-sector.md) | 132普通／退化／有效範圍通過 | 本項基本語法有手冊支持；發現行為／算法／文案差異，未完整驗收 | 待核 | S02；普通扇形明示r/θ域、零退化及負角/多圈有向或累積延伸；模式無關原式正確。 |
| 53 | [web-det3 · 三階行列式](items/web-det3.md) | 23正常矩陣數學通過；近奇異可顯示0 | 原碼手冊相容阻塞：E/F不在3650已核實變數集 | 待核 | S01, S02；改七記憶九元素順序候選23組通過；明示顯示0不能證明不可逆，需縮放/高精度復核。 |
| 54 | [eq-cubic-full · 三次方程全解（牛頓＋二次）](items/eq-cubic-full.md) | 26核心案例13通過13差異；全解不可靠 | 原庫已排除；估算容量不能作精確硬體定論；E/F不在3650已核實變數集 | 待核 | S01, S08；先檢殘差/導數零，保護牛頓與循環，收斂才分解；一次需◢且降階不得跌入三次尾段；導數Δ≤0無兩極值。 |
| 55 | [date-shift · 日期加減天數（連星期）](items/date-shift.md) | 73/73普通／已定義正常化通過 | 原庫已排除；估算容量不能作精確硬體定論；E/F不在3650已核實變數集；Int無3650手冊可輸入支持；Stop無3650手冊命令支持 | 待核 | S01, S08；整數且起終年1…9999保守域；移除Int/E/F/Stop並重驗；保留明訂2月30日正常化，466B只估算。 |

## 5. 8 項功能狀態（全部有差異）

| 功能 | 既有測試摘要，不作總成功率 | 關鍵差異／共享修法 |
|---|---|---|
| [COMP](items/comp.md) | 157項69符合；3650手冊支持80項中45差異 | STO/RCL、M/Ans、冪次/域、log、Rnd、分數/格式、DRG/DMS、hyp、nCr優先序、π/e及E/F；S01/02/03/05/06/09 |
| [CMPLX](items/complex.md) | 84項51符合、33差異 | ENG=i、一般^/√限制、一次格式覆寫、首次re/r、離開模式清Ans虛部、禁Pol/Rec、θ頁不亮i；S01/02/04/09 |
| [BASE](items/base.md) | 116案42符合、74差異 | 直接radix/LOGIC、變數vsHEX digit、二補數/前綴、signed范围/截尾、禁科學輸入、and優先序、DEL例外、BASE命令；S01/02/03/06/08/09 |
| [SD／REG](items/statistics.md) | 270項182符合、88差異 | 樣本編輯CL、S-VAR層級、Quad雙根、左operand預測、TYPE留資料、確認CLR、Ans、退化/NaN/DT解析；S03/09/10 |
| [原生微積分](items/calculus.md) | 73案27符合、46差異旗標 | 官方鍵序、3650 COMP限定、50FH所有入口能力禁用、AST巢狀/Pol/Rec限制、tol收斂、Time Out Error；S01/02/06/09/11 |
| [50FH FMLA／CONST](items/formulas.md) | 117項70符合、47差異；40常數符合PLUS表 | 13條主結果/物理量與比較目錄不符；變數留存/重跑/LOOK、跨model污染、原子CONST、gas R不一致；S01/09/12；exact型號目錄待核 |
| [Prog引擎](items/program-engine.md) | 53斷言17符合、36差異；129觀察 | Ans、命令/文法/label、◢、mode/能力/擴充、容量估算、editor、Setup、ClrMemory與失敗狀態；S01…09 |
| [按鍵／LCD](items/key-display.md) | 64斷言7符合、57差異；1800動作12例外 | 實鍵分派、REPLAY/STO/CLR/INS、畫布隱藏答案/切數、跨model污染、OFF殘留/P2–P4；既有公開瀏覽觀察；S03/04/05/09/10 |

### FMLA／CONST重要證據界線

與兩份官方**比較**目錄不符的13條是03、04、05、09、10、11、14、17、18、19、21、22、23，涉及海倫主結果、P/Q含義、RC電阻端電壓、dB/Z主值、初/觀測速度、氣體求壓力、線速度離心力、Bernoulli固定C及stadia而不是地平線公式。應先確認exact目錄再重設輸入量和主結果，不把正確量只藏NOTE。

另有完全不依賴比較固件的軟件缺陷：50FH未完公式切到3650仍可執行；CONST與数字黏接、DEL改科學指數；理想氣體R=8.314510與CONST R=8.314472矛盾。可先修這些不变量。40常數符合PLUS的2000 CODATA表，50FII的2010表不同，不能盲目更新成2010或現代數值。二次第二根目前NOTE可讀，不能說完全不存在，也沒有確證DOWN鍵選第二根的exact記錄。

## 6. 失敗／阻塞必須明示

| 類別 | 數量／狀態 | 說明 |
|---|---|---|
| 完成代理 | 63／63 | 55程式＋8功能；均回報差異 |
| 失敗代理 | 0 | 提供Failures=[]，沒有被隱藏的failed agent |
| blocked代理／缺報告 | 0 | 63份現有item report齊全 |
| exact50FH細節驗收 | 阻塞 | 指南／全部語法、變數、常數版本、優先序、錯誤細則未核 |
| 實體硬體驗收 | 阻塞 | 兩款裝置均不可用；0項physical-device verified |
| 精確token容量 | 阻塞 | 無完整表，已知010例不符；共享總量可確認 |
| 最終GitHub＋Vercel | 未完成 | 本次只讀彙整，無commit/push/deploy或同SHA驗收 |

未核項包括完整下溢/歸零、範圍端點捨入、原生末式完成EXE節奏、部分禁止操作的精確error碼、頻率域、REG DT Ans、PRNG序列、LCDoverflow回退及ROM末位。不能用新增一般數學oracle替代這些證據。

## 7. GitHub＋Vercel最終交付閘門（下一階段，不是本報告已完成）

1. 先合併最小共享補丁，再逐項算法／契約修正；保留原套件並另加入63項已發現反例的**model-aware**回歸。每項用自己oracle，不從模擬器輸出反造expected。
2. 每程式提供runMode、角度前提/副作用、有效輸入域、提示/输出數量、覆寫記憶、canonical原生token與容量「估算」；未核型號明示，沒有來源就不勾「真機完全相容」。
3. Calculator public API、真正React/LCD畫布及production瀏覽都覆蓋；prompt/◢數值可見，最後EXE不覆蓋答案，error不顯完成，舊Ans/狀態不污染新run，BASE無pageerror。兩張原機身照片hash保持不變。
4. 對精確兩款的完整相容承諾，补exact50FH官方指南或型號硬體鍵錄／容量counter及必要golden cases；3650手冊支持可先落實，缺物理機時標「手冊對照」，不可冒稱實測。
5. 主流程在私人`kingtmc314/dualcalc`記錄修正commit SHA、push分支、測試摘要，再以同SHA部署`https://dualcalc.vercel.app`；保存Vercel deployment ID、production URL及公開頁面驗收結果，確證部署不是舊bundle。
6. 若手冊／硬體仍缺，只能交付**修正且清楚標明限制的網頁模擬器**。GitHub推送與Vercel部署成功不會把缺證變成兩款真機或55程式全面認證。

## 8. 完整證據封存與來源

[結構化findings.json](/home/ubuntu/DualCalc-audit-20261207/findings.json)包含全部63項報告逐字正文、按節拆分的發現、55筆完整快照及狀態、12組去重共享修法、原始型號基線、Failures/blocked清單和發布閘門。正文完整保留每項expected/actual、測試與限制，不以本報告簡表取代。JSON的item記錄是報告封存與彙整，不是假稱原workflow result物件的逐字複製。

[精確型號來源核對報告](manual-sources.md)完整保留來源URL、hash、出版識別、下載阻塞與比較指南限制。本文沒有重新搜尋來源。

- 精確3650：[官方指南](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)，已驗hash `1748b9af30811867c6d177ecb675e1d35c9d5fda225e564f6f78d1c44b9ec5d2`。命令E-46–52、變數E-16、Ans E-14、數值/域E-54–56；字形已由來源代理目視核對E-47。
- 精確50FH：[國際產品頁](https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/)、[香港產品頁](https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/)，僅確認列出的產品資訊。
- 比較限定：[fx-50F PLUS官方指南](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf)、[fx-50F II／4650F II官方指南](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/2022/mutual/f/fx-50FII_fx-4650FII_CN.pdf)。不同型號優先序、cursor warning與常數版本不能互換。
- 第三方封面而非內頁：[Wikimedia照片](https://commons.wikimedia.org/wiki/File:User%27s_guide_of_Casio_fx-50FH_II.jpg)。PDF抽取會損毀◢/⇒/≥/≤等glyph，不能把text extract當原生literal文法。

