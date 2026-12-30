# រចនាសម្ព័ន្ធរបាយការណ៍ និងសិទ្ធិ User

## ស្ថានភាពបច្ចុប្បន្ន

នៅលើម៉ាស៊ីនសាកល្បង Express និង [PostgreSQL](../database/README.md) គ្រប់គ្រងគណនី សិទ្ធិ និងរបាយការណ៍។ ជំហានទី៦ បានបើក [API សម្រាប់អនុកម្មវិធី ១.១](../server/early.cjs) ក្នុងផ្ទាំងគណនី សម្រាប់បញ្ចូល បញ្ជូន ត្រឡប់ឱ្យកែ ពិនិត្យ និងអនុម័តតាមសិទ្ធិ។ ទំព័រសាធារណៈនៅតែប្រើទិន្នន័យយោងក្នុង JavaScript។ សូមមើល [ស្ថានភាពគម្រោង](../PROJECT_STATUS.md) និង [ការបើក Backend](../server/README.md)។

![ប្លង់ទំនាក់ទំនងទិន្នន័យ](reporting-erd.svg)

## ទិន្នន័យមេ

ផែនការ → កម្មវិធី → អនុកម្មវិធី → ផ្នែករង (បើមាន) → សូចនាករ។ សូចនាករគន្លឹះកម្រិតកម្មវិធីអាចភ្ជាប់នឹងកម្មវិធីផ្ទាល់។

| កម្មវិធី | អនុកម្មវិធី | ផ្នែករង |
|---|---|---|
| ១ | ១.១, ១.២, ១.៣ | គ្មានក្នុងម៉ឺនុយប្រភពដែលបានពិនិត្យ |
| ២ | ២.១, ២.២ | គ្មានក្នុងម៉ឺនុយប្រភពដែលបានពិនិត្យ |
| ៣ | ៣.១, ៣.២ | គ្មានក្នុងម៉ឺនុយប្រភពដែលបានពិនិត្យ |
| ៤ | ៤.១, ៤.២ | គ្មានក្នុងម៉ឺនុយប្រភពដែលបានពិនិត្យ |
| ៥ | ៥.១, ៥.២, ៥.៣, ៥.៤ | ៥.៣.១–៥.៣.៤ ស្ថិតក្រោម៥.៣ |

`data/education-structure.json` មាន៥កម្មវិធី ១៣អនុកម្មវិធី ៤ផ្នែករង និង២០៦បញ្ជីសូចនាករ៖ ១៩៥ធាតុយោងពីទំព័រអនុកម្មវិធី/ផ្នែករង និង១១សូចនាករគន្លឹះកម្រិតកម្មវិធី។ ចំនួននេះជាចំនួនធាតុក្នុង catalogue មិនមែនការបញ្ជាក់ចំនួនសូចនាករផ្លូវការដែលមិនស្ទួនទេ។

ឈ្មោះដូចគ្នានៅទីតាំងផ្សេងគ្នាមាន ID ផ្សេងគ្នា។ កុំបូក ឬបញ្ចូលគ្នាតាមឈ្មោះដោយស្វ័យប្រវត្តិ។ ម្ចាស់ទិន្នន័យត្រូវបញ្ជាក់ថាជាសូចនាករតែមួយ ឬជាកម្រិត/វិមាត្រផ្សេងគ្នាសិន។

ID ដែលបានរៀបចំជាលេខសម្គាល់ក្នុងប្រព័ន្ធ។ `officialCode` ទុកជា `null` រហូតបានកូដ M&E ផ្លូវការ។ នៅពេលនាំចូល Database ត្រូវរក្សា ID ជាអចិន្ត្រៃយ៍ ហើយបន្ថែម ID ថ្មីសម្រាប់សូចនាករថ្មី។ កុំបង្កើត ID ឡើងវិញដោយប្ដូរលំដាប់ធាតុចាស់។

ប្រភេទផលសម្រេច/លទ្ធផល ឯកតា ប្រភេទតម្លៃ ទិសដៅប្រសើរឡើង និងវិមាត្រត្រូវផ្ទៀងផ្ទាត់ជាមួយម្ចាស់ទិន្នន័យ។ វាលទាំងនេះនៅ `null` និង `verificationStatus = awaiting_verification`។ Seed មិនមានតួលេខសមិទ្ធកម្ម ឬគោលដៅទេ។

## ទិន្នន័យតាមអង្គភាព និងឆ្នាំ

តារាងសំខាន់ក្នុងគំរូទិន្នន័យ និងវាលដែល Backend ត្រូវប្រើ

| Entity | វាលសំខាន់ |
|---|---|
| organizations | id, name, type, parentId, active |
| users | id, account identity, active |
| user_grants | userId, role, organizationId, includeDescendants, programId, subprogramId, componentId, grantedBy, revokedAt, revokedBy |
| reporting_periods | year, openForEntry, closedAt |
| assignments | id, frameworkId, indicatorId, organizationId, reportingYear, active |
| observations | id, assignmentId, dimensions, value, missingReason, notes, createdBy, submittedBy, reviewedBy, approvedBy, status, revision |
| targets | id, assignmentId, dimensions, value, sourceReference, approval metadata, revision |
| evidence | id, observationId, file metadata, uploadedBy |
| audit_events | observationId, revision, actorId, beforeData, afterData, happenedAt |

មន្ទីរ និងសាលារៀនភ្ជាប់តាម `organizations.parentId`។ កុំប្រើឈ្មោះអង្គភាពជាសោ និងកុំបង្កើតខេត្ត/សាលារៀនគំរូជាទិន្នន័យពិត។ អង្គភាពបិទត្រូវរារាំងការបញ្ចូលថ្មី ហើយរក្សាប្រវត្តិចាស់។

ការចូលរៀន កម្រិតថ្នាក់ ភេទ ឬទីតាំងលម្អិត បន្ថែមតែបើសូចនាករនោះបានកំណត់ក្នុង `allowedDimensions`។ ទទេមានន័យថាមិនបានអនុញ្ញាតវិមាត្របន្ថែម មិនមែនអនុញ្ញាតគ្រប់វិមាត្រទេ។

ត្រូវមាន unique constraint សម្រាប់ `(indicatorId, organizationId, reportingYear, canonical dimensions)` ក្នុង observation និង target ដាច់ដោយឡែក។ ការបញ្ជូនឡើងវិញកែ revision នៃរបាយការណ៍ដដែល មិនបង្កើតសមិទ្ធកម្មស្ទួន។

តម្លៃ `0` ជាលទ្ធផលពិត និងខុសពី `null`។ តម្លៃ `null` ត្រូវមាន `missingReason`។ កុំបំពេញឆ្នាំដែលខ្វះដោយមេគុណ ឬសន្មតថាជាសូន្យ។ គោលដៅរក្សានៅតារាង targets ដាច់ដោយឡែក មិនគណនាជាគោលដៅផ្លូវការពី mock data ឬគម្លាតដែលមិនបានផ្ទៀងផ្ទាត់ទេ។

## សិទ្ធិ និងដំណើរការរបាយការណ៍

| Role | ភារកិច្ចក្នុង scope ដែលបានផ្ដល់ |
|---|---|
| viewer | មើលរបាយការណ៍ដែលអនុម័តរួច |
| data_entry | បង្កើត កែ draft/returned របស់ខ្លួន និងបញ្ជូនស្នើពិនិត្យ |
| reviewer | ពិនិត្យ submitted ហើយបញ្ជូនទៅ reviewed ឬត្រឡប់ឱ្យកែ |
| approver | អនុម័ត reviewed ឬត្រឡប់ឱ្យកែ |
| administrator | គ្រប់គ្រងគណនី រចនាសម្ព័ន្ធ និងគោលដៅ; មិនមានសិទ្ធិកែ/អនុម័តលទ្ធផលដោយស្វ័យប្រវត្តិ |

Grant ត្រូវកំណត់អង្គភាព និងកម្មវិធី។ `includeDescendants` ត្រូវបើកច្បាស់លាស់ ដើម្បីមន្ទីរអាចធ្វើការលើអង្គភាពក្រោមឱវាទ។ `subprogramId` និង `componentId` អាចកំណត់ឱ្យតូចជាងកម្មវិធី។ គំរូ PostgreSQL មិនទទួល `*` ទេ។ សិទ្ធិទូទាំងប្រទេសត្រូវកំណត់នៅអង្គភាពមេ បើកការគ្របដណ្ដប់អង្គភាពក្រោមឱវាទ ហើយផ្ដល់សិទ្ធិតាមកម្មវិធីនីមួយៗ។

`lib/report-access.cjs` បដិសេធតាមលំនាំដើម។ Backend ត្រូវយក user ពី session ដែលបានផ្ទៀងផ្ទាត់ និងយក grant, indicator, organization, record ពី Database។ មិនទទួល role/scope/parent/status ពី request ឬ localStorage ជាភស្តុតាងសិទ្ធិឡើយ។ Client អាចលាក់ប៊ូតុងដើម្បី UX ប៉ុន្តែ server ត្រូវពិនិត្យសិទ្ធិម្តងទៀតគ្រប់ request រួមទាំង export និង upload/download ឯកសារ។

Workflow៖ `draft → submitted → reviewed → approved`។ Reviewer ឬ approver អាចបញ្ជូនត្រឡប់ជា `returned` នៅដំណាក់កាលរបស់ខ្លួន។ Data entry កែ returned ហើយបញ្ជូនឡើងវិញ។ ម្ចាស់របាយការណ៍មិនអាច review/approve របស់ខ្លួន ហើយ reviewer មិនអាច approve របាយការណ៍ដែលខ្លួនបាន review ទេ។ Approved និង submitted មិនអនុញ្ញាតឱ្យកែតម្លៃផ្ទាល់។ ករណីត្រូវកែ approved ត្រូវបង្កើតដំណើរការកែសម្រួល និង audit ដែលមានការអនុញ្ញាតជាមុន។

ការអនុម័តមិនមានន័យថាបោះពុម្ពជាសាធារណៈទេ។ គេហទំព័រសាធារណៈត្រូវប្រើ dataset ដែលម្ចាស់បានអនុញ្ញាតឱ្យផ្សព្វផ្សាយដោយឡែក។ មិនអនុញ្ញាត anonymous API ព្រោះឃើញ Dashboard បានទេ។

## លំដាប់អនុវត្ត Backend

1. បញ្ជាក់ការប្រើ PostgreSQL ជាមួយអង្គភាព ហើយជ្រើស Backend និងវិធីផ្ទៀងផ្ទាត់គណនី។
2. Import seed ទិន្នន័យមេ ហើយបញ្ជាក់ indicator metadata, official codes និងវិមាត្រ មុនបើកការបញ្ចូល។
3. Import បញ្ជីអង្គភាពពិត បង្កើត account និង grants ដែលម្ចាស់អនុញ្ញាត។ មិនមាន default password ឬ demo admin នៅក្នុង Project ទេ។
4. បង្កើត API ការពារដោយ session, CSRF protection បើប្រើ cookie, policy និង server-side validation។ ប្រើ `spec/observation-input.schema.json` និង `lib/report-validation.cjs` ជាមូលដ្ឋាន។ Validator មិនជំនួសការពិនិត្យសិទ្ធិទេ។
5. ពិនិត្យ reporting period បើក/បិទ។ កំណត់ createdBy, status, timestamps ពី server ហើយ reject extra fields។ រាល់ edit/transition ត្រូវ optimistic locking ដោយ revision និង transaction ដែលកត់ audit។ ទិន្នន័យ validated មិនមានន័យថាទទួលស្គាល់ជាផ្លូវការទេ។
6. ការបង្កើត/កែ target ត្រូវសិទ្ធិ manage_targets, metadata validation, audit និង workflow អនុម័តគោលដៅដែលអង្គភាពកំណត់។
7. បង្កើត form ចូលទិន្នន័យតាម assignment និងវិមាត្រ រួចភ្ជាប់តារាង/ក្រាហ្វទៅទិន្នន័យដែលបានអនុម័ត។ កំណត់រូបមន្ត និងលក្ខខណ្ឌវាយតម្លៃជាមួយម្ចាស់ទិន្នន័យ មុនបង្ហាញស្ថានភាពសមិទ្ធកម្មផ្លូវការ។
8. សាកល្បង IDOR/សិទ្ធិឆ្លងសាលា ខេត្ត កម្មវិធី ការអនុម័តខ្លួនឯង concurrent edits ឯកសារភ្ជាប់ និង audit នៅ API ពិត។

## បង្កើត seed និងតេស្ត

```text
node scripts/export-report-structure.cjs
node --test tests/report-domain.test.cjs
```

តេស្តខាងលើផ្ទៀងផ្ទាត់រចនាសម្ព័ន្ធ និងក្បួនជាម៉ូឌុល។ សម្រាប់តេស្តបន្ថែមជាមួយ SQL សូមមើល [ការសាកល្បងក្នុងអង្គចងចាំ](../database/README.md) និង [តេស្តគណនីតាម HTTP](../server/auth.test.cjs)។
