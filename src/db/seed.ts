import { randomUUID } from 'node:crypto';
import { db } from './index';
import { appSettings, tools, features } from './schema';

async function main() {
  await db
    .insert(appSettings)
    .values({ id: 1 })
    .onConflictDoNothing({ target: appSettings.id });

  const existingTools = await db.select().from(tools).limit(1);
  if (existingTools.length > 0) {
    console.log('Ya hay tools sembradas, se omite seed de datos de ejemplo.');
    return;
  }

  const seedTools = [
    {
      id: randomUUID(),
      name: 'GitHub',
      description: 'Control de versiones y colaboración de código.',
      status: 'existing' as const,
      features: [
        'Integración con Slack para notificaciones de PRs',
        'Plantillas de repositorio para nuevos proyectos',
        'Dashboard de métricas de código por equipo',
      ],
    },
    {
      id: randomUUID(),
      name: 'Notion',
      description: 'Documentación y gestión de conocimiento interno.',
      status: 'existing' as const,
      features: [
        'Plantilla estándar de onboarding',
        'Sincronización automática con el calendario',
        'Búsqueda unificada entre todos los workspaces',
      ],
    },
    {
      id: randomUUID(),
      name: 'Slack',
      description: 'Comunicación en tiempo real del equipo.',
      status: 'existing' as const,
      features: [
        'Bot de recordatorios de reuniones recurrentes',
        'Resumen diario automático de canales silenciados',
      ],
    },
  ];

  for (const t of seedTools) {
    await db.insert(tools).values({
      id: t.id,
      name: t.name,
      description: t.description,
      status: t.status,
    });
    for (const title of t.features) {
      await db.insert(features).values({
        id: randomUUID(),
        toolId: t.id,
        title,
        description: title,
      });
    }
  }

  console.log('Seed completado: app_settings + tools/features de ejemplo.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
