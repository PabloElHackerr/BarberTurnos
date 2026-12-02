"use client";

import type { DatesSetArg, EventClickArg, EventContentArg, EventInput } from "@fullcalendar/core";
import esLocale from "@fullcalendar/core/locales/es";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { type DateClickArg } from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { statusLabels, statusStyles } from "@/features/admin/status";
import { NewBookingDialog, type ServiceOption } from "@/features/appointments/components/new-booking-dialog";
import { callAction } from "@/lib/call-action";
import { subscribeAsUser } from "@/lib/supabase/realtime";
import { addDaysYmd, todayYmd, utcToZoned } from "@/lib/dates";

import { getCalendarDataAction, type CalendarSpecialDay } from "../actions";
import "./calendar.css";

export type BusinessHour = { daysOfWeek: number[]; startTime: string; endTime: string };

type Props = {
  barbershopId: string;
  timeZone: string;
  currency: string;
  shopName: string;
  services: ServiceOption[];
  businessHours: BusinessHour[];
  slotMinTime: string;
  slotMaxTime: string;
};

function toYmd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function renderEvent(arg: EventContentArg) {
  if (arg.event.display === "background") {
    return <span className="block p-1 text-[11px] text-muted-foreground">{arg.event.title}</span>;
  }
  const { service } = arg.event.extendedProps as { service: string };
  const minutes = arg.event.start && arg.event.end ? (arg.event.end.getTime() - arg.event.start.getTime()) / 60000 : 60;
  if (minutes <= 20 && arg.view.type.startsWith("timeGrid")) {
    return (
      <span className="block truncate px-1 text-[11px] leading-tight">
        {arg.timeText} · <span className="font-medium">{arg.event.title}</span>
      </span>
    );
  }
  return (
    <span className="flex min-w-0 flex-col overflow-hidden px-1 leading-tight">
      <span className="truncate text-[11px] opacity-80">{arg.timeText}</span>
      <span className="truncate text-xs font-medium">{arg.event.title}</span>
      <span className="truncate text-[11px] opacity-80">{service}</span>
    </span>
  );
}

/** Cerrado: todo el día rayado. Horario distinto: se resalta lo abierto y se raya el resto. */
function specialDayEvents(d: CalendarSpecialDay): EventInput[] {
  const next = addDaysYmd(d.date, 1);
  const base = { display: "background", classNames: ["time-block"] };
  if (!d.start || !d.end) {
    return [{ ...base, id: `closed-${d.id}`, title: d.reason ? `Cerrado: ${d.reason}` : "Cerrado", start: d.date, end: next, allDay: true }];
  }
  return [
    { ...base, id: `before-${d.id}`, start: `${d.date}T00:00:00`, end: `${d.date}T${d.start}:00` },
    {
      ...base,
      id: `open-${d.id}`,
      title: d.reason ? `Horario especial: ${d.reason}` : "Horario especial",
      start: `${d.date}T${d.start}:00`,
      end: `${d.date}T${d.end}:00`,
      classNames: ["special-hours"],
    },
    { ...base, id: `after-${d.id}`, start: `${d.date}T${d.end}:00`, end: `${next}T00:00:00` },
  ];
}

/**
 * Agenda día/semana/mes. Las horas se muestran en la zona de la barbería sin
 * importar la zona del dispositivo. Se refresca sola con Supabase Realtime.
 */
export function CalendarView(props: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const calendarRef = useRef<FullCalendar>(null);
  const rangeRef = useRef<{ from: string; to: string } | null>(null);
  const requestRef = useRef(0);
  const [events, setEvents] = useState<EventInput[]>([]);
  const [newBooking, setNewBooking] = useState<{ date: string; time: string } | null>(null);
  const [isMobile] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches);

  const load = useCallback(async () => {
    const range = rangeRef.current;
    if (!range) return;
    const id = ++requestRef.current;
    const result = await callAction(getCalendarDataAction(range));
    if (id !== requestRef.current) return;
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setEvents([
      ...result.data.bookings.map<EventInput>((b) => ({
        id: b.id,
        title: b.customer,
        start: b.start,
        end: b.end,
        backgroundColor: `color-mix(in oklch, ${statusStyles[b.status].event} 22%, var(--card))`,
        borderColor: statusStyles[b.status].event,
        textColor: "var(--foreground)",
        classNames: [`booking-${b.status}`],
        extendedProps: { service: b.service, status: b.status },
      })),
      ...result.data.blocks.map<EventInput>((b) => ({
        id: `block-${b.id}`,
        title: b.reason ? `No disponible: ${b.reason}` : "No disponible",
        start: b.start,
        end: b.end,
        display: "background",
        classNames: ["time-block"],
      })),
      ...result.data.specialDays.flatMap(specialDayEvents),
    ]);
  }, []);

  useEffect(
    () =>
      subscribeAsUser((supabase) =>
        supabase
          .channel(`calendar:${props.barbershopId}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "bookings", filter: `barbershop_id=eq.${props.barbershopId}` }, () => void load())
          // Bloqueos, días especiales y horario semanal (incluye eliminaciones; ver migración 009).
          .on("postgres_changes", { event: "*", schema: "public", table: "schedule_revisions", filter: `barbershop_id=eq.${props.barbershopId}` }, () => {
            void load();
            router.refresh();
          }),
      ),
    [props.barbershopId, load, router],
  );

  // Al cerrar la ficha (cambios de estado, reprogramación) se recarga el rango.
  const openBooking = searchParams.get("reserva");
  useEffect(() => {
    if (!openBooking) void load();
  }, [openBooking, load]);

  function onDatesSet(arg: DatesSetArg) {
    rangeRef.current = { from: toYmd(arg.start), to: toYmd(arg.end) };
    void load();
  }

  function onEventClick(arg: EventClickArg) {
    if (arg.event.display === "background") return;
    const params = new URLSearchParams(searchParams);
    params.set("reserva", arg.event.id);
    router.push(`${pathname}?${params}`, { scroll: false });
  }

  function onDateClick(arg: DateClickArg) {
    const date = toYmd(arg.date);
    if (date < todayYmd(props.timeZone)) return;
    const time = arg.allDay ? "" : `${String(arg.date.getHours()).padStart(2, "0")}:${String(arg.date.getMinutes()).padStart(2, "0")}`;
    setNewBooking({ date, time });
  }

  const nowWall = () => {
    const z = utcToZoned(new Date().toISOString(), props.timeZone);
    return `${z.ymd}T${z.hhmm}:00`;
  };

  return (
    <div className="calendar-shell rounded-xl border bg-card/50 p-2 sm:p-4">
      <FullCalendar
        ref={calendarRef}
        plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
        locale={esLocale}
        initialView={isMobile ? "timeGridDay" : "timeGridWeek"}
        headerToolbar={
          isMobile
            ? { left: "prev,next", center: "title", right: "today" }
            : { left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay,listWeek" }
        }
        footerToolbar={isMobile ? { center: "dayGridMonth,timeGridWeek,timeGridDay,listWeek" } : undefined}
        buttonIcons={false}
        buttonText={{ prev: "‹", next: "›", today: "Hoy", month: "Mes", week: "Semana", day: "Día", list: "Lista" }}
        timeZone="local"
        now={nowWall}
        nowIndicator
        allDaySlot={false}
        slotDuration="00:15:00"
        slotLabelInterval="01:00"
        slotMinTime={props.slotMinTime}
        slotMaxTime={props.slotMaxTime}
        scrollTime="08:00:00"
        businessHours={props.businessHours}
        height="auto"
        expandRows
        stickyHeaderDates
        dayMaxEvents={3}
        firstDay={1}
        eventTimeFormat={{ hour: "numeric", minute: "2-digit", meridiem: "short" }}
        slotLabelFormat={{ hour: "numeric", meridiem: "short" }}
        events={events}
        eventContent={renderEvent}
        eventClick={onEventClick}
        dateClick={onDateClick}
        datesSet={onDatesSet}
        eventDidMount={(info) => {
          const status = info.event.extendedProps.status as keyof typeof statusLabels | undefined;
          if (status) info.el.setAttribute("aria-label", `${info.event.title}, ${statusLabels[status]}`);
        }}
      />

      <NewBookingDialog
        key={newBooking ? `${newBooking.date}-${newBooking.time}` : "closed"}
        services={props.services}
        timeZone={props.timeZone}
        currency={props.currency}
        today={todayYmd(props.timeZone)}
        shopName={props.shopName}
        open={newBooking !== null}
        onOpenChange={(open) => {
          if (!open) {
            setNewBooking(null);
            void load();
          }
        }}
        initialDate={newBooking?.date}
        initialTime={newBooking?.time}
        hideTrigger
      />
    </div>
  );
}
