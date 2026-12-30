# បន្តការងារពី Computer ឬ Laptop ផ្សេង

គោលដៅគឺអាចប្រើ Codex ជាមួយកូដនៅម៉ាស៊ីនថ្មី ទោះបិទម៉ាស៊ីនចាស់ក៏ដោយ។ ឯកសារនេះសម្រាប់ Windows x64 និង Node.js 24។ ប្រើតែម៉ាស៊ីន និងគណនីដែលមានសិទ្ធិចូលគម្រោង។

## ១. ទាញកូដក្នុង PowerShell

ដំឡើង Git និង Node.js 24 ហើយពិនិត្យជាមុន។

```powershell
git --version
node -v
npm.cmd -v
```

**ម៉ាស៊ីនថ្មី** បើក PowerShell នៅថតដែលចង់រក្សាគម្រោង រួចប្រើពាក្យបញ្ជាខាងក្រោម។ បើ GitHub ស្នើឱ្យចូលគណនី សូមចូលតាមកម្មវិធីរុករកលើម៉ាស៊ីននោះ។

```powershell
git clone https://github.com/thoeunsombo/MoEYS-Dashboard.git
Set-Location MoEYS-Dashboard
```

**មានគម្រោងរួច** បើក PowerShell ក្នុងថតគម្រោង។ បើកំពុងបើក Server សូមបិទតាមផ្នែកទី៥ មុនធ្វើបច្ចុប្បន្នភាព។

```powershell
git status -sb
git branch --show-current
```

បើនៅលើ `main` ហើយគ្មានការកែប្រែកំពុងធ្វើ ប្រើ៖

```powershell
git pull --ff-only origin main
git log -3 --oneline
```

បើនៅសាខាផ្សេង មានការកែប្រែសល់ ឬ Git បដិសេធការទាញ សូមរក្សាការងារទុក ហើយឱ្យ Codex ពិនិត្យភាពខុសគ្នាមុនបន្ត។ កុំបង្ខំលុបការងារក្នុងម៉ាស៊ីន។

## ២. បើកថតក្នុង Codex

ចូលគណនី ChatGPT និង workspace ដែលប្រើសម្រាប់គម្រោង។ ក្នុង Codex ជ្រើស **Add new project** ឬ **Ctrl + O** ហើយបើកថតដែលមាន `AGENTS.md` និង `index.html`។ ចាប់ផ្ដើមការសន្ទនាថ្មីដោយសារខាងក្រោម។

> សូមបន្តគម្រោង MoEYS Dashboard ជាភាសាខ្មែរ។ អាន AGENTS.md, PROJECT_STATUS.md និង PROJECT_CONTEXT.md រួចពិនិត្យសាខា កូដ និងការកែប្រែក្នុងម៉ាស៊ីន។ ប្រាប់ខ្ញុំថាដល់ណាហើយ និងណែនាំខ្ញុំមួយជំហានម្ដងៗតាម SETUP.md។ សម្រាប់ការហាត់ សូមប្រើតែ Pilot ដាច់ដោយឡែក។

Git ផ្ទេរតែឯកសារដែលបាន commit និង push។ ការសន្ទនាចាស់ គណនីក្នុង PostgreSQL របាយការណ៍ និងឯកសារប្រជុំឯកជននៅដាច់ដោយឡែក។ កុំចម្លងថតគណនី Codex, session, ឯកសារ .key ឬតំណអញ្ជើញទៅ Git ឬការសន្ទនា។

## ៣. ដំឡើង និងពិនិត្យ

នៅថតមេគម្រោង ដំឡើងពេលប្រើលើកដំបូង ឬពេលកញ្ចប់ផ្លាស់ប្ដូរ។ រត់មួយបន្ទាត់ម្ដង ហើយឈប់ពិនិត្យបើមានកំហុស។ កុំកំណត់ `MOEYS_TEST_LOCAL` សម្រាប់ការប្រើធម្មតា។

```powershell
npm.cmd --prefix server ci --ignore-scripts
npm.cmd --prefix database ci --ignore-scripts
npm.cmd --prefix database test
npm.cmd --prefix server test
node server/pilot.cjs --check
```

ផ្ទៀងផ្ទាត់ថាតេស្តគ្មានកំហុស និងលំហាត់បង្ហាញ `PASS`។ មើល [លទ្ធផលយោង](PROJECT_STATUS.md)។ ជម្រើស `--check` រត់លំហាត់ក្នុងអង្គចងចាំរួចបិទ។

## ៤. ជ្រើសរើសរបៀបប្រើ

### ក. ហាត់បញ្ចូល ត្រួតពិនិត្យ និងអនុម័ត

```powershell
npm.cmd --prefix server run pilot
```

បើកឯកសារ `start.html` តាមទីតាំងដែលបង្ហាញក្នុង Terminal។ ប្រើតំណឯកជនមួយដងសម្រាប់បង្កើតពាក្យសម្ងាត់ថ្មីនៃគណនីនីមួយៗ។ [ផ្ទាំង Pilot](http://127.0.0.2:3136/pages/account.html?early=1) ប្រើឆ្នាំ ២០២៦ សម្រាប់ហាត់ និងឆ្នាំ ២០២៥ សម្រាប់មើលលទ្ធផលគំរូដែលបានអនុម័ត។ ចាកចេញមុនប្ដូរគណនី។

| លំដាប់ | គណនី | លំហាត់ទិន្នន័យគំរូ |
|---|---|---|
| ១ | `pilot.entry` | បញ្ចូល ៨០% រក្សាព្រាង ហើយបញ្ជូន |
| ២ | `pilot.review` | ផ្ញើត្រឡប់ឱ្យកែ ដោយបញ្ជាក់មូលហេតុ |
| ៣ | `pilot.entry` | កែជា ៨២.៥% រក្សាទុក ហើយបញ្ជូនវិញ |
| ៤ | `pilot.review` | ពិនិត្យ និងបញ្ជាក់ |
| ៥ | `pilot.approve` | ផ្ទៀងផ្ទាត់ និងអនុម័ត |
| ៦ | `pilot.view` | ពិនិត្យលទ្ធផលអនុម័តសម្រាប់ឆ្នាំដដែល |

ទិន្នន័យ Pilot នៅក្នុងអង្គចងចាំ។ ពេលបិទ ឬផុត ២៤ ម៉ោង ត្រូវចាប់ផ្ដើមលំហាត់ថ្មី។

### ខ. ប្រើ PostgreSQL ដែលរក្សាទិន្នន័យលើម៉ាស៊ីន

```powershell
npm.cmd --prefix server start
```

ការបើកលើកដំបូងបង្កើត PostgreSQL ក្នុងម៉ាស៊ីន តារាង និងបញ្ជីយោង។ ទុក Terminal បើក រួចចូល [Dashboard](http://127.0.0.1:3100/)។ ប្រើ Server នេះសម្រាប់គណនី។ Live Server មិនដំណើរការ API ទេ។

បើមិនទាន់មានគណនី ចុច **Win + R** រួចបញ្ចូល `%LOCALAPPDATA%\MoEYS-Dashboard\first-login.html`។ ចុចបង្កើតអ្នកគ្រប់គ្រងដំបូង ហើយជ្រើសពាក្យសម្ងាត់ផ្ទាល់ខ្លួនយ៉ាងតិច ១៥ តួ។ លើកក្រោយប្រើ [ផ្ទាំងគណនី](http://127.0.0.1:3100/pages/account.html)។ មើល [ការប្រគល់សិទ្ធិ និងបើកវគ្គ](server/README.md) មុនបញ្ចូលទិន្នន័យ។

PostgreSQL ប្រើ `127.0.0.1:55437` និងរក្សាទុកក្នុង `%LOCALAPPDATA%\MoEYS-Dashboard`។ កុំលុបថតនេះដើម្បីដោះស្រាយបញ្ហា ឬបើកច្រកសាកល្បងទៅអ៊ីនធឺណិត។ ការផ្ទេររបាយការណ៍ចាស់ត្រូវប្រើនីតិវិធីបម្រុងទុក និងស្ដារដែលអង្គភាពអនុញ្ញាត។

## ៥. បិទ និងប្ដូរម៉ាស៊ីន

ចុច **Ctrl + C** នៅ Terminal ដែលកំពុងបើកសេវា។ បើបានប្រើ PostgreSQL ក្នុងផ្នែក ខ សូមបិទវាក្រោយ Web Server ឈប់។

```powershell
npm.cmd --prefix server run stop-db
```

មុនចាកចេញ ពិនិត្យ `git status -sb` និង `git diff`។ កត់ស្ថានភាពក្នុង [PROJECT_STATUS.md](PROJECT_STATUS.md) និងការផ្លាស់ប្ដូរសំខាន់ៗក្នុង [CHANGELOG.md](CHANGELOG.md)។ ជ្រើសតែឯកសារអនុញ្ញាត ពិនិត្យ `git diff --cached` រួច commit និង push ទៅសាខាដែលបានឯកភាព។ ពិនិត្យថា commit នៅ GitHub ត្រូវនឹងម៉ាស៊ីននេះ។ នៅម៉ាស៊ីនបន្ទាប់ អនុវត្តផ្នែកទី១ មុនកែបន្ត។
