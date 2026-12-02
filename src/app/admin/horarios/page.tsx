import { HydratedFieldset } from "@/components/hydrated-fieldset";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/features/admin/components/page-header";
import { canManage, requireAdminContext } from "@/features/auth/session";
import { BlocksPanel } from "@/features/schedule/components/blocks-panel";
import { OverridesPanel } from "@/features/schedule/components/overrides-panel";
import { WeeklyHoursEditor } from "@/features/schedule/components/weekly-hours-editor";
import { getUpcomingBlocks, getUpcomingOverrides, getWeeklyHours } from "@/features/schedule/queries";
import { todayYmd } from "@/lib/dates";

export const metadata = { title: "Horarios" };

export default async function SchedulePage({ searchParams }: PageProps<"/admin/horarios">) {
  const ctx = await requireAdminContext();
  const { tab } = await searchParams;
  const [hours, overrides, blocks] = await Promise.all([
    getWeeklyHours(ctx),
    getUpcomingOverrides(ctx),
    getUpcomingBlocks(ctx),
  ]);
  const today = todayYmd(ctx.shop.timezone);
  const manager = canManage(ctx);
  const initialTab = tab === "especiales" || tab === "bloqueos" ? tab : "semanal";

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Horarios" description="Lo que configures aquí es lo que los clientes ven como disponible." />
      <Tabs defaultValue={initialTab} className="gap-4">
        <TabsList>
          <TabsTrigger value="semanal">Semanal</TabsTrigger>
          <TabsTrigger value="bloqueos">Bloqueos</TabsTrigger>
          <TabsTrigger value="especiales">Festivos</TabsTrigger>
        </TabsList>
        <TabsContent value="semanal">
          <HydratedFieldset>
            <WeeklyHoursEditor initial={hours} editable={manager} />
          </HydratedFieldset>
        </TabsContent>
        <TabsContent value="bloqueos">
          <HydratedFieldset>
            <BlocksPanel blocks={blocks} timeZone={ctx.shop.timezone} today={today} />
          </HydratedFieldset>
        </TabsContent>
        <TabsContent value="especiales">
          <HydratedFieldset>
            <OverridesPanel overrides={overrides} today={today} editable={manager} />
          </HydratedFieldset>
        </TabsContent>
      </Tabs>
    </div>
  );
}
