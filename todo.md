[-] авторизацию по ссылке
[-] управления складом
[|] управление договорами

Цели приложения:

1. Мониторинг исполнения проектов
2. Управление складом
3. Управление договорами
4.

# Scripts for MinIO bucket migration

npm run minio:migrate-bucket -- --dry-run # only list what would be copied
npm run minio:migrate-bucket # copy contracts → epr
npm run minio:migrate-bucket -- --remove # copy, then delete the old bucket
