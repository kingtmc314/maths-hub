# Prog 語法、容量及執行審核

**審核對象：單一 feature `program-engine`。結論：發現差異（differences-found），不能宣稱兩款實機完全相容。**

本次唯讀審核 `/home/ubuntu/dualcalc`，開始與完成測試時的 HEAD 均為 `83946aa701de7bd3031a82b1e927a9ab019b67b8`。沒有修改 application source、shared config、Git、其他審核員檔案或機器照片；只建立本報告及 `program-engine*` 測試檔案。沒有實體計算機，沒有做實機驗證，也沒有改動／部署 GitHub 或 Vercel。本報告反映本地該 commit，不把 Vercel 上線版本視為已驗證。

## 1. 證據強度及關鍵更正

fx-3650P II 的依據是已從 Casio 官方下載並驗證的 [English User's Guide](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)，本地檔為 `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`。本文 E-xx 均指手冊**印刷頁碼**；文字抽取僅供定位，◢、⇒、≥、≤ 的抽取會失真。

**必須更正預設前提：fx-3650P II 官方手冊 E-48–E-49 明確支援 If／Then／Else／IfEnd、For／To／Step／Next、While／WhileEnd、Break。不能把這些 structured controls 列為該型號不支援。** 正向測試亦證明 app 的基本 block 執行可成功。相反，Isz／Dsz／Stop／Rtn／Prog／Return／字串不是此手冊列出的程式命令，不能拿其他 Casio 機系的語法當作該 exact model 的已確認規格。

fx-50FH II 完整 exact-model 官方手冊尚未取得。其 [官方產品頁](https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/) 已確認 680 bytes、四程式區、`:`／`◢`，**沒有確認完整 command set、byte token table、控制流程／錯誤／結束語意**。fx-50F PLUS 的官方手冊是 comparison guide，不是 fx-50FH II 的替代規格。本次對 fx-50FH II 執行的測試列為實作觀察，而非 exact-model parity 通過／失敗證明。詳細來源限制見 `/home/ubuntu/DualCalc-audit-20261207/manual-sources.md`。

## 2. 實際測試與重跑方式

[可執行測試](/home/ubuntu/DualCalc-audit-20261207/tests/program-engine.ts) 使用絕對 imports，直接呼叫現有 `tokenize`、`parseProgramTokens`、`runProgram`、`Calculator.saveProgram/runProgram/press`，不複製／替換應用引擎，也不設置 localStorage。程式模式、UI 按鍵路徑採用真實 Calculator API；Studio／calculator React 頁面差異則以相同 API 實測結果加 source tracing 確認，未進行瀏覽器 DOM 點擊。

```bash
cd /home/ubuntu/dualcalc
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  --tsconfig /home/ubuntu/dualcalc/tsconfig.json \
  /home/ubuntu/DualCalc-audit-20261207/tests/program-engine.ts
```

最終結果：**53 個斷言，17 PASS、36 DIFF；另 129 項觀察；exit code 1**。此 exit 1 是已知 parity regression 的偵測結果，不是測試工具啟動失敗。部分負向語法斷言以「Studio 不應顯示語法正確、app validator 應報錯」編碼；不主張實機一定禁止先把無效程式存進 editor，手冊確定的是無效語法應在執行時產生錯誤，而非正常算出值。

完整 [JSON 結果](/home/ubuntu/DualCalc-audit-20261207/tests/program-engine-results.json) 與 [執行 log](/home/ubuntu/DualCalc-audit-20261207/tests/program-engine.run.log) 均已保存。

另外實際重跑 `node_modules/.bin/tsx scripts/library-test.ts`，結果 **55/55 programs passed，exit 0**；估計容量的相容宣稱為 fx-50FH II 55/55、fx-3650P II 53/55，見 [baseline log](/home/ubuntu/DualCalc-audit-20261207/tests/program-engine-library-baseline.log)。但該測試 `scripts/library-test.ts:9–28` 固定 COMP／DEG／DEC、Ans=0；`:28` 不帶 model ParseOptions，`:9–45` 不經 Calculator 的模式、記憶體及 UI runner，`:110–119` 只按 estimate bytes／metadata 宣稱相容。因此它不能推翻本報告的型號語法／流程落差，也不能證明所有程式所有輸入正確。

## 3. 命令覆蓋對照

| 項目 | fx-3650P II 手冊 | app 實測 | fx-50FH II 證據 |
|---|---|---|---|
| `?→A`、assignment、`:` | E-46 支援 | 正常 prompt/assignment 可跑；裸 `?`／`?→` 亦被誤接受 | 完整 grammar 未確認 |
| `◢` | E-47 current statement output + pause | expression output 可 pause；assignment 後 `◢` 被拒絕 | 官方頁明列 ◢，細節未確認 |
| `⇒`、relations | E-47 回傳 1/0 並存 Ans | 基本跳過通過；Ans 不更新 | 未確認 |
| Goto／Lbl | E-47 同程式、整數 0–9、缺 label 為 Syntax ERROR | 任意 num／var／cmd label；缺 label 回 Goto ERROR | 未確認，不能移植其他機 labels |
| If／For／While／Break | E-48–E-49 **明確支援** | 正向 controls 通過；強制 Then／Next／To 未驗證 | 不能以 PLUS guide 證明 exact model |
| Deg／Rad／Gra、Fix／Sci／Norm | E-50 支援且按模式限制 | 有實作，但設定同步／Norm2／參數驗證有誤 | 未確認 |
| FreqOn／FreqOff、DT | E-50、E-52，SD／REG | tokenizer/parser 拒絕 | 未確認 |
| Dec／Hex／Bin／Oct | E-51，BASE | tokenizer/parser 拒絕 | 未確認 |
| M+／M− | E-51，COMP／CMPLX／BASE | 程式文字 `1M+`／`1M-` 不能 parse | 未確認 |
| ClrMemory／ClrStat、Rnd | E-51 | 存在但 memory 引用與 Rnd 精度有誤 | 未確認 |
| Isz／Dsz／Stop／Rtn | 不在 E-46–E-52 command reference | app 作為共用語法接受 | 沒有 exact-model 驗證，屬未驗證擴充 |
| Prog／Return、字串 | 不在該 reference | Prog／Return／引號字串均 Syntax ERROR；Rtn 只是 Stop 的 alias，並無 call stack | 未確認，不能稱缺少這些是50FH defect |

## 4. 具體發現

### PE-01 — High：程式的 Ans 固定在開始執行的舊值

**重現／actual：** 初始 Ans=0，兩款 app 的 `3:Ans+1`、`3→A:Ans+1`、`?→A:Ans+1`（輸入3）皆輸出1，而非4；`3◢:Ans+1` 輸出3、1，而非3、4。手冊 E-46–E-47 的例式 `?→A:A²:Ans²`／`?→A:A²◢:Ans²`，輸入3，本 app 分別輸出0及9、0；**expected：81及9、81**。`1=1⇒2→A:Ans` 得0而非2。這不是 source 推測，raw runner 與 Calculator runner 均重現。

**原因／files：** `client/src/engine/program/runner.ts:40–42,69–98,104–106,151–154` 只更新 `state.lastValue`，沒有更新 `ctx.ans`；`client/src/engine/evaluator.ts:83` 讀的是 `ctx.ans`。`client/src/engine/calculator.ts:882–908,1995–1997` 建立另一個 context；`:2031–2033` 在 ◢ 只更新 Calculator state 的 Ans，不會回寫 generator context。

**來源：** fx-3650P II E-14 Ans 更新時機、E-46–E-48 程式例式及 relational result 存 Ans；fx-50FH II 僅觀察同樣實作問題，exact rule 未確認。

**最小修正：** 在程式 statement boundary 集中 commit calculation result 到 `ctx.ans`，並透過 callback 同步 calculator state。assignment／prompt／print／relation condition 都須按手冊時機更新；不要在每個 expression 子樹中途更新，否則含 Ans 的同一 expression 會改變意義。以上八類測試應納入回歸。

### PE-02 — High：已明文支援的非 COMP 程式命令及 M+/M− 缺失

**重現／actual：** 使用正確 run mode：SD 的 `FreqOff:1`、REG 的 `FreqOn:1`、BASE 的 `Hex:10`／`Bin:10`、SD 的 `1;2 DT:3`、REG 的 `1,2;3 DT:4`、COMP 的 `1M+:M`／`1M-:M`，全部 `saveProgram` 回 `Syntax ERROR`。**expected：** 按手冊 grammar 接受，且分別改 frequency／base、加入統計 sample／frequency、累加／減 independent memory；Hex 10 應為十六進制16，Bin 10 應為2。本測試先驗證能否接受，因 parse 失敗尚無執行語意可驗證。

**files：** `client/src/engine/tokenizer.ts:57–85` 缺 FreqOn／FreqOff／Dec／Hex／Bin／Oct／DT；`client/src/engine/program/parser.ts:76–152` 缺相應 AST；`client/src/engine/types.ts:211–225` 沒有 data/memory statements；`client/src/engine/calculator.ts:1050–1092` 有一般統計鍵功能，未提供程式 runner 的對應輸入介面。

**來源：** fx-3650P II E-50–E-52。50FH app 同樣拒絕，但 exact-model 手冊未確認，不能把這些結果直接定性為50FH不符手冊。

**最小修正：** 為 exact model 定義 command capability 與合法 run modes，加入 statistical input AST、memory add/subtract AST、base/frequency setup；共用既有記憶體／統計 callback，不以 word 分割冒充 scientific expression；測試 SD／REG／BASE，不只 COMP。

### PE-03 — High：無效語法正常執行、label 規格及錯誤代碼不符

**重現／actual：** `If 1:2` 儲存成功並輸出2；`For 1→A To 2:A◢`（缺 Next）及 `For 1→A 2:A◢:Next`（缺 To）成功輸出1、2；`Goto A:Lbl A:2`、label10／1.5 均成功輸出2；裸 `?`、`?→` 亦成功 prompt 並輸出0。`Goto 9` 缺 label，在執行時顯示 **Goto ERROR**。**expected：** fx-3650P II If 必有 Then、For 必有 Next／grammar 必有 To；prompt grammar 為 `?→{variable}`；label 為整數0–9；缺 label 必為 **Syntax ERROR**。

**files：** `program/parser.ts:35–40,81–99,106–119,155–163`；`program/runner.ts:213–216,234–239`；`Studio.tsx:65–77,241–248` 會依此 parser 顯示「語法正確」。全部相對路徑位於 `client/src/`。

**來源：** E-46–E-48。特別注意：**漏 IfEnd 不應一律改為 error**，E-48 明言 omission 本身不報錯，可能出現意外流程；本次沒有把這個容許行為列為 defect。

**最小修正：** 在 parser 對 mandatory tokens 做 require；Lbl/Goto 按型號驗證整數range；缺對應label用 Syntax ERROR。保存時可為 virtual editor 允許未完成draft，但不得標「語法正確」或執行成功。保留 source offset／line，供錯誤游標定位，而非所有 statement `line:0`。

### PE-04 — Medium：◢ 不是獨立 statement separator，assignment output 被誤拒絕

**重現：** `2→A◢:3` 在兩款 app 均 `Syntax ERROR`。**expected：** fx-3650P II E-47 的格式是 `{statement}◢{statement}`，不只 `{expression}◢`；E-46 的 assignment 是 statement，此例應在存A=2後輸出／暫停，再繼續3。

**files：** `client/src/engine/program/parser.ts:155–184`：assignment 分支立即 return，只有 expression 分支會消費 triangle；下次 parseStatement 看見 triangle 即失敗。`types.ts:211–225` 的 print AST 只能容納 Expr。

**最小修正：** 將 ◢ 設為對前一 statement result 的 output/pause modifier 或獨立 instruction，讓 assignment 等 statement 也可接 ◢；不要只對 expression postfix 生效。此期待為手冊語法推導，沒有實機驗證 assignment-output key sequence；50FH 的完整規則亦未確認。

### PE-05 — High：模型／run mode 能力没有約束，fx-3650P II 不存在的 E/F 亦被宣稱可用

**重現／actual：** fx-3650P II 下 `2→E:3→F:EF` 可以保存；兩款 app 把 BASE run mode 的 `sin(30)` 正常算為0.5，且 API 接受 run mode `PROG`。**expected：** exact3650 E-16 的 variable memory 是 A、B、C、D、X、Y，另有 independent M；不是 E／F。E-43 的 run modes 只有 COMP／CMPLX／BASE／SD／REG；scientific function 的 BASE exclusions 亦必須套用於 program，不是設 `ctx.program=true` 就全開。

**files：** `client/src/engine/types.ts:4,156–174`、`tokenizer.ts:287–295`、`calculator.ts:128–138,1958–1974,1993–1997`、`evaluator.ts` 只零散驗證 mode（如 i），沒有 exact-model function gate。

**影響：** 機械掃描55個程式 source，共7個使用E/F：eq-linear2、sta-reg、fun-fib、web-triangle-area、web-det3、eq-cubic-full、date-shift；baseline 已因容量排除最後兩個3650，因此仍有至少5個在宣稱3650相容的集合內使用沒有手冊依據的 E/F。本段不重做這些獨立程式的數學審核。

**最小修正：** 模型規格加入 allowed variables／functions／program commands／run modes，tokenization/parser/save/run 共用 validation。3650不應默默新增E/F以讓範例通過；改寫相關程式或排除相容標示。50FH產品頁的七／九變量描述不一致，須 exact guide確認，不能用3650規格替代。

### PE-06 — High：未驗證擴充當作 Casio BASIC，Isz/Dsz 連自身頂層與 block 都不一致

**actual：** `Stop`、`Rtn` 被接受且都是永久結束；沒有 call stack；`Prog 1`／`Return`／`"HELLO"◢`／`"42"◢` 拒絕。兩型號的 `2→A:Isz A:7→B:B` 結果7，包入 `If 1:Then ... :IfEnd` 卻為0；Dsz 也有相同頂層skip失效。六個 library sources 含 Stop：nth-prime、nth-factor、calc-bisect、dat-leap、fun-fib、date-shift。

**expected／證據限制：** 3650的 verified command reference沒有 Isz、Dsz、Stop、Rtn、Prog、Return、string syntax；**不能把這些標成「已驗證實機命令」**。50FH沒有 exact guide；不可斷言其確切 Isz/Dsz zero-skip 方向，更不能默認典型其他Casio機的規則。本報告不以一般 Casio BASIC 記憶斷言 Isz/Dsz 哪個分支應被跳過；但 app 接受同一擴充在頂層及block产生不同skip結果是已重現的內部不一致。

**files：** `client/src/engine/tokenizer.ts:57–85,393–395`；`program/parser.ts:122–124,145–149`；`program/runner.ts:49–53,181–197,220–233`：`skipNext` 只由 execBlock 消費，頂層pc loop完全忽略；CodeEditor.tsx:4將這些word高亮為command，`calculator.ts:1652–1680` 的P-CMD亦列Stop。

**最小修正：** strict exact-model grammar 與「virtual extensions」明確分離；3650 strict reference以已確認command為準，把含Stop程式改為verified Goto/Lbl/Break控制或排除exact compatibility。對50FH先取得exact guide／Casio確認，不先移植Isz/Dsz或For規則。若另外保留virtual Isz/Dsz，統一頂層與block dispatch，並另外说明其非實机保證的語意。

### PE-07 — High：容量數字既不等於官方範例，UI 又沒有標估算

**actual：** 官方 E-44 的 `?→A:A×2.54` editor count為 **010**；`estimateTokenBytes` 回 **9**。四槽皆存此字串後app顯示每槽9B、全機36B。byte estimator把所有numeric decimal point刪去，又按自行假定command/function长度計算。

**expected：** 至少官方已量示的例式必須等於10；680/390 是全機四槽shared容量，不是單槽各680/390。兩型號的四槽加總與容量gate確實有實作，並有正向測試；但**總容量數字正確，不代表token cost正確**。沒有完整official token-byte table，不能推出所有command一byte、所有function兩byte、或每個小數点必一byte的通則。

**files：** `client/src/engine/program/bytecode.ts:3–7` 聲稱follow published instruction lengths且UI標estimate，與已檢閱來源／實際UI不符；`:13–20,30–32,46–51` 是假定byte表；`calculator.ts:1932–1970`將estimate用作hard save gate；`Studio.tsx:123–131,227–229,246–251,411–424` 顯示「即時計 bytes」、`本程式／全機`，沒有估算聲明。

**來源：**3650 E-43–E-44 exact容量及010圖；50FH官方產品680B／4槽；`manual-sources.md:40–46`明列table未驗證。

**最小修正：** 先把「exact byte／可在實機存入」宣稱改成「估算，token costs未完整驗證」，移除錯誤published lengths註解；取得權威token表或實機逐token量示後才用作exact gate。即使修正decimal例式，也不能宣稱完整byte table已校準。新增手冊010golden fixture及共享memory測試，library compatibility另外檢查grammar/model，不能只看byte。

### PE-08 — High：Studio／calculator editor 強制COMP，會改寫既存程式的不可變run mode

**重現／actual：** `saveProgram('P1','i+i','CMPLX')` 可正常輸出2i；模仿Studio再存同一source到COMP，原slot的mode變COMP，隨後 `Math ERROR`。API亦可任意把已有mode換成其他mode。**expected：**3650 E-44：只能在new program創建時assign run mode，建立後不能改；應提供五種mode創建選擇並在編輯保留mode。

**files：** `client/src/pages/Studio.tsx:91–93`硬寫COMP；`components/calculator/Display.tsx:319–326`省略mode而落入defaultCOMP；`engine/calculator.ts:1958,1971`每次覆寫mode；`:1393–1400` new editor沒有run-mode selection。

**最小修正：** 新slot先選合法run mode；已有slot save只更新code/name、保留mode，若要換mode須delete/new。Studio／Library／calculator editor用相同mode-aware API，顯示固定mode；不能把model badge當作mode選擇。50FH同樣重現被改寫，但exact mode不可變規則尚未以其手冊確認。

### PE-09 — High：實機 Prog／MODE／P-CMD key workflow 未接到程式編輯器

**actual：**已有P1=2，在COMP按 `Prog → 1`，app只打開P1 submenu（Run/Edit/Delete），沒有執行；3650 expected E-45是Prog→slot number即執行。按 `MODE → 6`，app先列P1–P4而非手冊的EDIT/RUN/DEL。建立P1再 `SHIFT → 3 (P-CMD) → 1`，實測 `programEditor='P1'`，普通expression tokens變成 `['Lbl']`，stored code仍空，React程式textarea的本地code也沒有讀取這些tokens。普通EXE也沒有editor-specific插入colon處理；在editor空expression上什麼也沒插入。

**files：** `client/src/engine/calculator.ts:485–486,588–590,995–1018,1393–1400,1499–1525,1652–1680,1852–1855`；`client/src/components/calculator/Display.tsx:300–317,343–349`。

**expected／source：**3650 E-44–E-46的new→runmode→key input、edit、Prog run、P-CMD page scrolling及EXE輸入separator流程。50FH的exact key-menu流程沒有手冊確認，僅列實作同樣脫節。

**最小修正：** 不改照片／按鍵區域；修正程式state machine與menu transitions，把程式key tokens寫入同一program draft；editor EXE輸入colon、EXIT/AC儲存退出；或把現在textarea明確稱virtual Studio，不聲稱照片鍵盤已重現實機程式操作。

### PE-10 — High：Setup/Rnd 程式執行與display state不一致

**actual／expected：**`Norm 2:0.00001`後仍是NORM1而非NORM2；`Fix 10:1`可以保存而手冊只準n=0–9；`Rad:sin(π÷2)`算出1，但Calculator的display.angle仍DEG，將程式ctx設定與可見設定拆開。`Fix 2:Rnd(1÷3)→A:A×3`內部A是0.3333333333，結果0.9999999999（UI FIX2可呈1.00）；**expected：Rnd按Fix2將A圓為0.33，結果0.99**。

**files：**`client/src/engine/calculator.ts:895–907` Norm忽略value；`program/runner.ts:171–179` angle只改ctx、不回調Calculator；`program/parser.ts:137–141`無參數range；`evaluator.ts:373–375` Rnd硬寫10而context沒有display digits。

**來源：**3650 E-49–E-51（setup同正常settings，有些在program結束後保留；Norm1/2、Fix0–9、Rnd按display format）。不主張exact50FH所有persistence規則。Rad還須補做「pause期間indicator／prompt使用的angle」測試，避免不同contexts使用DEG/RAD。

**最小修正：**把current display config傳入program context、建立統一setup callback並同步angle／Fix／Sci／Norm；Rnd用實際display rounding規則；合法mode／range一起驗證，Sci0代表10digits亦須fixture，不可随意clamp。

### PE-11 — High：ClrMemory callback替換變數物件，後續assign只寫到失效的context

**重現／actual：**`2→A:ClrMemory:5→A:A`在兩型號app輸出5，但完成後Calculator state.variables.A仍0。**expected：**清除後再assign5必須令外部A亦為5，後續程式／普通計算能讀同一value；不能只有正在跑的generator看見5。

**files：**`client/src/engine/program/runner.ts:160–167`先清ctx.variables，再調callback；`client/src/engine/calculator.ts:882–894`callback用 `this.state.variables=zeroVars()` 替換物件，而generator繼續持有舊reference；`:69–72`後續assignment寫舊物件。

**來源：**3650 E-46 assignment、E-51 ClrMemory；50FH同樣實作觀察。M variable另外與state.memory雙存亦需同步回歸，本次僅觀察 `5→M:M`，沒有把未額外重現的M+跨程式結果當作已證實發現。

**最小修正：**清除時原地mutate同一variable object，或以read/write memory callback替代snapshot reference；統計snapshot也要在DT/ClrStat後重新更新，防止未来PE-02新增DT後讀舊stats。

### PE-12 — Medium：runtime失敗仍用done/已完成呈現，且error污染下一次成功執行

**重現／actual：**`1÷0`產生Math ERROR，Calculator立刻 `running=null`、`aux='P1 done'`、result仍Running…。再保存／執行`2`，result=2但error仍Math ERROR。Studio `lastRun`只記slot/output、不記success/error，`!running && lastRun`一律顯示綠色「已完成」；若第一步同步出錯，effect還可能沒捕捉running而顯示READY／先前結果。**expected：**failed、aborted、completed分開；失敗需顯示error且停止，下一次開始須clear error，不能宣稱程式成功。

**files：**`client/src/engine/calculator.ts:1983–2014`未clear error、`:2062–2065,2083–2089`失敗共用finishRun；`client/src/pages/Studio.tsx:33,87–89,101–110,312–319`沒有terminal status。

**最小修正：**Running/lastRun加terminal status與error/source位置；finishRun收reason；只有normal completion顯示已完成／success toast；開始run時清舊error，error時更新顯示並保留可修正位置。3650 E-45要求錯誤後用左右鍵定位program editor；目前也沒有source mapping（statement line固定0）。

## 5. 已通過部分與不可擴大的結論

基本 `:` sequential execution、`⇒`true/false下一statement、valid Goto/Lbl、If/Else、For/Step（含descending）、While初始false、While內Break、`?→A`輸入後assignment，針對3650的正向測試均通過。手冊沒有說If／For／While不支援；不能以「fix compatibility」為名刪掉這些合法命令。

app兩款實作的prompt→EXE→◢output pause→EXE next→implicit final output→再EXE結束序列已實測；AC會永久丟棄running generator，之後EXE不恢復。這些測試證實app行為，**沒有證實實機final EXE/end/STOP timing完全一致**。公式最後一個結果是implicit print event，因而app在最後結果還保持running直到額外EXE；手冊本次未提供足夠exact end細節，不列為已證實硬體差異。Stop/Rtn目前是終止不是pause/resume，不能混用名詞。

未做／尚不確定：exact50FH完整commands與label規則、strings/call-return支持、所有token costs、slot overhead、nested block label跳入語意及重複label、程序角度setup哪些在結束後保留的精細規則、硬體錯誤時間點及錯誤editor cursor。`Goto 1:If 1:Then Lbl 1:2:IfEnd`在app回Goto ERROR（只索引頂層labels），但沒有把nested jumpentry的未明確語意升為獨立手冊已證實findings。步數200,000 safety guard及tick scheduling屬virtual runner限制，不能冒充實機Memory ERROR規格。

## 6. 最小修復順序與發布驗收建議

1. 先修Ans、ClrMemory identity、mode-aware save/run、error terminal status；這些在現有API即可做，且有可執行fixtures。
2. 為3650建立exact documented capabilities與grammar validation，補SD／REG／BASE／M+/M−；移除或隔離未驗證擴充。調整使用E/F、Stop的library相容標示／source，不以generic55/55作為證據。
3. 把byte數字明確標估算，先匹配010fixture，取得完整權威token表前不得保證實機容量。
4. 修Prog／MODE／P-CMD editor流程，**保持原機器照片及hit-area外觀不變**；Studio不是另一套COMP-only執行語意。
5. 取得exact fx-50FH II guide／Casio確認再做該型號parity；不能借PLUS／50F II guide消除證據缺口。由主代理在授權範圍內統一修復、完整測試後才GitHub提交及Vercel部署，本唯讀審核沒有進行該等修改。
