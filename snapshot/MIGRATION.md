# Move to the standalone TimeAtlas

The legacy app remains at [Doc-Weave-Kit](https://doc-weave-kit.github.io/tools/time-atlas/). Keep it installed until the [new app](https://everyday-kit.github.io/TimeAtlas/) has been verified and your data has been checked. Each origin has its own storage, service worker and installed app.

1. In the old app, open Settings → Backup and export a JSON file. Keep it private. It contains your groups, schedules, notes and contacts.
2. Open the new app in the browser or install it. In the context you will use, export any existing settings first. Import the saved file under Settings, check the group count and active group, then confirm replacement.
3. Verify home clock, groups and schedules. Set language and theme again. Schema 2 excludes language, theme, recent clocks, selected instant, location permissions and device coordinates.
4. Wait for the offline status to say ready. Reopen the installed app without network access. An old icon continues to run the original app. Remove it only after checking the new one.

For a public link, keep the s or legacy atlas query value and QR fragment on the new project URL. A plain app link needs no query. The new app uses its own title and icon everywhere. Never paste a settings backup into a URL.

## 迁移到独立版 TimeAtlas

新旧站点的浏览器存储、离线缓存和桌面图标互相独立。新版验证完成前，请保留旧应用。

1. 在旧版「设置」的备份区域导出 JSON。文件包含分组、日程、备注及联系人，请妥善保管。
2. 打开新版。如果日常使用主屏幕应用，先添加到主屏幕，再通过新图标打开。若已有新配置，先单独备份。导入旧文件，核对分组数量和当前分组，再确认替换。
3. 检查当前城市、分组和工作时间。语言、主题、最近城市、选中时间、定位授权及设备坐标不在备份内。按需重新设置。
4. 等待提示已准备好离线使用，断网重开验证。确认迁移成功后再考虑移除旧图标。

旧分享链接仍可在旧站打开。迁移公开链接时保留 s 或旧版 atlas 参数和片段即可。应用首页无须任何参数。不要把备份内容放进网址。

## Release and rollback

Continue serving the original site until owner approval. At cutover, keep the old export path and old service worker available. Update links only after a live audit, preserve public share data and avoid redirecting offline sessions. If a release must be rolled back, revert the content in a new commit on main so the version increases and the worker verifies a fresh complete cache.
