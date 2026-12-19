import { useEffect, useMemo, useState } from "react";
import { Box, Flex, Text, Button, Skeleton, useColorModeValue } from "@chakra-ui/react";
import { useNavigate } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import { useAuth } from "../AuthContext";
import { supabase } from "../../api/supabase";
import { quickAction } from "../../config/adminNavConfig";

/**
 * Inicio del Admin.
 * Idea: cada dato es un objeto de la óptica, no una tarjeta de métricas.
 *  - Etiquetas de armazón colgadas de un riel: lo pendiente (más grande = más urgente).
 *  - Ticket de caja: el dinero del día, con puntos guía y borde troquelado.
 *  - Regla de acero: 30 días de ventas, una marca por día con su número.
 *  - Libreta de fiados: quién debe, con palitos de conteo por semana de atraso.
 */
const ACCENT = "#00A88E";
const AMBER = "#E9A23B";
const RED = "#D64545";
const PAPER = "#F8F8F4";
const INK = "#16231F";
const FONT_HEAD = "'Bricolage Grotesque', 'Segoe UI', system-ui, sans-serif";
const FONT_NUM = "'DM Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace";

const money = (v) => `$${(Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const moneyShort = (v) => `$${Math.round(Number(v) || 0).toLocaleString("es-EC")}`;
const dayStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const dayOf = (iso) => (iso ? dayStr(new Date(iso)) : "");

const TAG_BIG = [52, 46, 42, 38, 34];
const TAG_W = [162, 148, 138, 128, 120];
const TAG_STRING = [30, 52, 22, 44, 34];
const TAG_TILT = [-2.2, 1.6, -1, 2.2, -1.6];
const HAND = "'Caveat', 'Segoe Print', 'Bradley Hand', cursive";

const useFonts = () => {
  useEffect(() => {
    if (document.getElementById("algora-home-fonts")) return;
    const l = document.createElement("link");
    l.id = "algora-home-fonts";
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,800&family=DM+Mono:wght@400;500&family=Caveat:wght@500;700&display=swap";
    document.head.appendChild(l);
  }, []);
};

const Leader = ({ label, value, strong, color }) => (
  <Flex align="baseline" fontFamily={FONT_NUM} fontSize={strong ? "15px" : "13px"} fontWeight={strong ? 500 : 400} color={color || INK}>
    <Text as="span" whiteSpace="nowrap">{label}</Text>
    <Box flex="1" mx={2} borderBottom="2px dotted" borderColor="rgba(22,35,31,0.35)" transform="translateY(-3px)" />
    <Text as="span" whiteSpace="nowrap">{value}</Text>
  </Flex>
);

/** Etiqueta de armazón: cuelga de un hilo, con agujero real y un leve vaivén al pasar el mouse. */
const HangTag = ({ rank, big, label, hot, onClick }) => (
  <Box position="relative" pt={`${TAG_STRING[rank]}px`} w={`${TAG_W[rank]}px`} flexShrink={0} sx={{ filter: "drop-shadow(0 10px 8px rgba(0,0,0,0.22)) drop-shadow(0 0 0.6px rgba(22,35,31,0.7))", transformOrigin: "50% 0", transform: `rotate(${TAG_TILT[rank]}deg)`, transition: "transform .5s cubic-bezier(.3,1.6,.5,1)", "&:hover, &:focus-within": { transform: "rotate(0deg)" } }}>
    <Box position="absolute" top={0} left="50%" w="2px" ml="-1px" h={`${TAG_STRING[rank] + 20}px`} bg="#8D9692" />
    <Box
      as="button" onClick={onClick} textAlign="left" w="full" position="relative" bg={PAPER} color={INK}
      px={4} pt="38px" pb={4}
      _focusVisible={{ outline: `3px solid ${ACCENT}`, outlineOffset: "3px" }}
      sx={{
        clipPath: "polygon(16% 0, 84% 0, 100% 9%, 100% 100%, 0 100%, 0 9%)",
        WebkitMask: "radial-gradient(circle 6px at 50% 20px, transparent 97%, #000 100%)",
        mask: "radial-gradient(circle 6px at 50% 20px, transparent 97%, #000 100%)",
      }}
    >
      <Text fontFamily={FONT_HEAD} fontWeight={800} letterSpacing="-0.045em" lineHeight="0.95" fontSize={`${TAG_BIG[rank]}px`} color={hot ? RED : INK}>{big}</Text>
      <Text mt={2} fontSize="14px" lineHeight="1.25" fontWeight={500}>{label}</Text>
      <Box mt={3} h="5px" borderRadius="full" bg={hot ? RED : ACCENT} w={`${44 - rank * 6}px`} />
    </Box>
    <Box position="absolute" top={`${TAG_STRING[rank] + 14}px`} left="50%" ml="-9px" boxSize="18px" borderRadius="full" border="3px solid #B4BAB7" pointerEvents="none" />
  </Box>
);

/** Palitos de conteo: cada grupo de cinco lleva su tachón. */
const Tally = ({ n, color }) => {
  const groups = Math.floor(n / 5), rest = n % 5;
  const G = (k) => (
    <svg key={k} width="26" height="22" viewBox="0 0 26 22" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round">
      <path d="M4 3v16M9 3v16M14 3v16M19 3v16M1 15L23 6" />
    </svg>
  );
  const R = rest > 0 && (
    <svg key="r" width={rest * 5 + 4} height="22" viewBox={`0 0 ${rest * 5 + 4} 22`} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round">
      {Array.from({ length: rest }, (_, i) => <path key={i} d={`M${3 + i * 5} 3v16`} />)}
    </svg>
  );
  return <Flex align="center" gap="3px">{Array.from({ length: groups }, (_, i) => G(i))}{R}</Flex>;
};

const AdminDashBoard = () => {
  useFonts();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [hover, setHover] = useState(null);
  const [updated, setUpdated] = useState(new Date());

  const muted = useColorModeValue("gray.600", "gray.400");
  const text = useColorModeValue("gray.800", "gray.100");
  const line = useColorModeValue("gray.200", "whiteAlpha.200");
  const barIdle = useColorModeValue("#C9D1CE", "#3E4B47");
  const rowHover = useColorModeValue("blackAlpha.50", "whiteAlpha.100");

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setLoading(true);
      const now = new Date();
      const today = dayStr(now);
      const yesterday = dayStr(addDays(now, -1));
      const start60 = dayStr(addDays(now, -59));
      const startUTC = new Date(`${yesterday}T00:00:00`).toISOString();
      const df60 = new Date(`${dayStr(addDays(now, -60))}T00:00:00`).toISOString();

      const safe = async (p) => { try { const r = await p; return r.data || []; } catch { return []; } };

      const [abonos, egresos, sales60, openSales, debtSales, corrections, dfAbonos, dfSettled, stock, lines] = await Promise.all([
        safe(supabase.from("abono_payments").select("amount,payment_method,paid_at").gte("paid_at", startUTC).limit(5000)),
        safe(supabase.from("egresos").select("value,payment_in,date").gte("date", yesterday).limit(2000)),
        safe(supabase.from("sales").select("date,total,is_refund").eq("is_refund", false).gte("date", start60).limit(10000)),
        safe(supabase.from("sales").select("id,date,is_refund").eq("is_completed", false).limit(2000)),
        safe(supabase.from("sales").select("id,credit,date,patient_id,is_refund,patients(pt_firstname,pt_lastname,pt_phone)").gt("credit", 0).limit(1500)),
        safe(supabase.from("correction_requests").select("id").eq("status", "pending")),
        safe(supabase.from("abono_payments").select("amount,paid_at,sales!inner(branchs_id)").eq("payment_method", "datafast").gte("paid_at", df60).limit(5000)),
        safe(supabase.from("datafast_settlements").select("branchs_id,settlement_date,gross_amount").gte("settlement_date", dayStr(addDays(now, -60))).limit(500)),
        safe(supabase.from("inventario").select("id").eq("category", "armazon").lte("quantity", 5).limit(200)),
        safe(supabase.from("consignment_lines").select("unit_cost,manual,sale_id").eq("status", "pending").limit(2000)),
      ]);

      // Caja de hoy / ayer
      const sum = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
      const todayAb = abonos.filter((a) => dayOf(a.paid_at) === today);
      const yestAb = abonos.filter((a) => dayOf(a.paid_at) === yesterday);
      const byMethod = {
        efectivo: sum(todayAb.filter((a) => a.payment_method === "efectivo"), (a) => a.amount),
        transferencia: sum(todayAb.filter((a) => a.payment_method === "transferencia"), (a) => a.amount),
        datafast: sum(todayAb.filter((a) => a.payment_method === "datafast"), (a) => a.amount),
      };
      const cobrado = byMethod.efectivo + byMethod.transferencia + byMethod.datafast;
      const egresosHoy = sum(egresos.filter((e) => String(e.date).slice(0, 10) === today), (e) => e.value);
      const cobradoAyer = sum(yestAb, (a) => a.amount) - sum(egresos.filter((e) => String(e.date).slice(0, 10) === yesterday), (e) => e.value);

      // Ventas 30 días + 30 anteriores
      const perDay = {};
      sales60.forEach((s) => { const k = String(s.date).slice(0, 10); perDay[k] = (perDay[k] || 0) + (Number(s.total) || 0); });
      const days = Array.from({ length: 30 }, (_, i) => { const k = dayStr(addDays(now, -(29 - i))); return { day: k, total: perDay[k] || 0 }; });
      const total30 = days.reduce((s, d) => s + d.total, 0);
      const prev30 = Array.from({ length: 30 }, (_, i) => perDay[dayStr(addDays(now, -(59 - i)))] || 0).reduce((s, v) => s + v, 0);
      const soldTodayCount = sales60.filter((s) => String(s.date).slice(0, 10) === today).length;

      // Retiros
      const pending = openSales.filter((s) => !s.is_refund);
      const late = pending.filter((s) => (Date.now() - new Date(s.date).getTime()) / 86400000 > 7).length;

      // Datafast sin conciliar (días anteriores a hoy)
      const gross = {};
      dfAbonos.forEach((a) => {
        const k = `${a.sales?.branchs_id}_${dayOf(a.paid_at)}`;
        gross[k] = (gross[k] || 0) + (Number(a.amount) || 0);
      });
      const settled = {};
      dfSettled.forEach((s) => { settled[`${s.branchs_id}_${s.settlement_date}`] = Number(s.gross_amount) || 0; });
      const dfPending = Object.keys(gross).filter((k) => !k.endsWith(today) && Math.abs((settled[k] ?? -1) - gross[k]) > 0.009).length;

      // Por cobrar: agrupado por paciente
      const debtors = {};
      debtSales.filter((s) => !s.is_refund).forEach((s) => {
        const k = s.patient_id || s.id;
        const d = debtors[k] || { name: `${s.patients?.pt_firstname || ""} ${s.patients?.pt_lastname || ""}`.trim() || "Paciente", phone: s.patients?.pt_phone, amount: 0, oldest: s.date };
        d.amount += Number(s.credit) || 0;
        if (new Date(s.date) < new Date(d.oldest)) d.oldest = s.date;
        debtors[k] = d;
      });
      const debtList = Object.values(debtors).sort((a, b) => b.amount - a.amount);
      const totalDebt = debtList.reduce((s, d) => s + d.amount, 0);

      // Por pagar a proveedores (solo cuenta lo ya retirado)
      let supplierOwed = 0;
      const manual = lines.filter((l) => l.manual);
      let doneManual = new Set();
      if (manual.length) {
        const ms = await safe(supabase.from("sales").select("id,is_completed,is_refund").in("id", manual.map((l) => l.sale_id)));
        doneManual = new Set(ms.filter((m) => m.is_completed && !m.is_refund).map((m) => m.id));
      }
      lines.forEach((l) => { if (!l.manual || doneManual.has(l.sale_id)) supplierOwed += Number(l.unit_cost) || 0; });

      setData({
        byMethod, cobrado, egresosHoy, neto: cobrado - egresosHoy, cobradoAyer,
        days, total30, prev30, soldTodayCount,
        pendingCount: pending.length, late,
        dfPending, corrections: corrections.length, lowStock: stock.length, supplierOwed,
        debtList, totalDebt,
      });
      setUpdated(new Date());
      setLoading(false);
    };
    load();
  }, [user]);

  const rows = useMemo(() => {
    if (!data) return [];
    const r = [];
    if (data.corrections > 0) r.push({ big: String(data.corrections), label: data.corrections === 1 ? "corrección por revisar" : "correcciones por revisar", to: "/correction-requests", hot: true });
    if (data.dfPending > 0) r.push({ big: String(data.dfPending), label: data.dfPending === 1 ? "día de Datafast sin conciliar" : "días de Datafast sin conciliar", to: "/datafast-reconciliation", hot: true });
    if (data.late > 0) r.push({ big: String(data.late), label: data.late === 1 ? "retiro atrasado (más de 7 días)" : "retiros atrasados (más de 7 días)", to: "/retreats-patients", hot: true });
    if (data.supplierOwed > 0) r.push({ big: moneyShort(data.supplierOwed), label: "por pagar a proveedores", to: "/consignments" });
    if (data.lowStock > 0) r.push({ big: String(data.lowStock), label: data.lowStock === 1 ? "armazón por agotarse" : "armazones por agotarse", to: "/inventory" });
    return r.slice(0, 5);
  }, [data]);

  const name = user?.user_metadata?.firstname || user?.firstname || "";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
  const dateRaw = new Date().toLocaleDateString("es-EC", { weekday: "long", day: "numeric", month: "long" });
  const dateLabel = dateRaw.charAt(0).toUpperCase() + dateRaw.slice(1);

  const maxDay = data ? Math.max(...data.days.map((d) => d.total), 1) : 1;
  const bestDay = data ? data.days.reduce((b, d) => (d.total > b.total ? d : b), data.days[0]) : null;
  const delta = data && data.prev30 > 0 ? Math.round(((data.total30 - data.prev30) / data.prev30) * 100) : null;
  const vsYesterday = data ? data.neto - data.cobradoAyer : 0;

  const whatsapp = (d) => {
    const phone = (d.phone || "").replace(/\D/g, "");
    if (phone.length < 10) return;
    const msg = `Hola ${d.name.split(" ")[0]}, te recordamos que tienes un saldo pendiente de ${money(d.amount)} por tus lentes. ¡Te esperamos!`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  return (
    <Box p={{ base: 5, md: 10 }} maxW="1180px" mx="auto" color={text}>
      {/* Encabezado */}
      <Flex justify="space-between" align="end" gap={4} wrap="wrap" mb={{ base: 8, md: 12 }}>
        <Box>
          <Text fontFamily={FONT_HEAD} fontWeight={800} letterSpacing="-0.035em" lineHeight="1" fontSize={{ base: "40px", md: "60px" }}>
            {greeting}{name ? `, ${name}` : ""}.
          </Text>
          <Text mt={2} color={muted}>{dateLabel}</Text>
        </Box>
        <Button onClick={() => navigate(quickAction.path)} bg={ACCENT} color="white" _hover={{ bg: "#00967f" }} borderRadius="full" px={7} h="46px">
          {quickAction.label}
        </Button>
      </Flex>

      <Flex direction={{ base: "column", lg: "row" }} gap={{ base: 10, lg: 14 }} align="flex-start">
        {/* Columna izquierda */}
        <Box flex="1" minW={0} w="full">
          {/* Etiquetas colgadas de un riel */}
          <Text fontSize="sm" color={muted} mb={3}>Pendientes: cuanto más grande la etiqueta, más urgente</Text>
          <Box position="relative" pt={2}>
            <Box h="9px" borderRadius="full" bgGradient="linear(to-b, #E6E9E8, #9AA3A0)" boxShadow="0 2px 4px rgba(0,0,0,0.25)" />
            <Box position="absolute" top="3px" left="10px" boxSize="5px" borderRadius="full" bg="#6E7774" />
            <Box position="absolute" top="3px" right="10px" boxSize="5px" borderRadius="full" bg="#6E7774" />
            <Flex gap="0" align="flex-start" px={2} minH="120px" overflowX="auto" overflowY="hidden" pb={6} sx={{ "& > *:not(:first-of-type)": { marginLeft: "-4px" } }}>
              {loading ? <Skeleton h="150px" w="200px" mt={6} /> : rows.length === 0 ? (
                <HangTag rank={0} big="Todo al día" label="No hay correcciones, retiros atrasados ni pagos por revisar." onClick={() => {}} />
              ) : rows.map((r, i) => (
                <HangTag key={r.label} rank={i} big={r.big} label={r.label} hot={r.hot && i === 0} onClick={() => navigate(r.to)} />
              ))}
            </Flex>
          </Box>

          {/* Regla de acero */}
          <Box mt={{ base: 12, md: 16 }}>
            <Flex align="baseline" gap={3} wrap="wrap">
              <Skeleton isLoaded={!loading} minW="120px">
                <Text fontFamily={FONT_HEAD} fontWeight={800} letterSpacing="-0.03em" fontSize={{ base: "34px", md: "44px" }} lineHeight="1">
                  {data ? moneyShort(data.total30) : "$0"}
                </Text>
              </Skeleton>
              <Text color={muted}>
                vendido en 30 días
                {delta !== null && <Text as="span" color={delta >= 0 ? ACCENT : RED} fontWeight="semibold"> · {delta >= 0 ? "+" : ""}{delta}% frente a los 30 anteriores</Text>}
              </Text>
            </Flex>

            <Box mt={5} onMouseLeave={() => setHover(null)}>
              <Flex h="130px" align="flex-end" gap="3px" px="6px">
                {(data?.days || Array.from({ length: 30 }, () => ({ day: "", total: 0 }))).map((d, i, arr) => {
                  const isToday = i === arr.length - 1;
                  const isBest = bestDay && d.day === bestDay.day && d.total > 0;
                  return (
                    <Box key={d.day || i} flex="1" h="100%" display="flex" alignItems="flex-end" onMouseEnter={() => setHover(d)} onFocus={() => setHover(d)} tabIndex={0} aria-label={`${d.day}: ${money(d.total)}`}>
                      <Box w="100%" borderTopRadius="2px" h={`${Math.max(d.total > 0 ? 4 : 2, (d.total / maxDay) * 100)}%`} bg={isToday ? ACCENT : isBest ? AMBER : barIdle} />
                    </Box>
                  );
                })}
              </Flex>
              {/* El cuerpo de la regla */}
              <Flex px="6px" h="46px" borderRadius="3px" position="relative" boxShadow="0 10px 18px -10px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.7)"
                bgGradient="linear(to-b, #E9ECEB, #C3CAC7)" color="#2A3532">
                {(data?.days || Array.from({ length: 30 }, () => ({ day: "" }))).map((d, i, arr) => {
                  const dom = d.day ? Number(d.day.slice(8, 10)) : 0;
                  const major = dom === 1 || dom % 5 === 0 || i === arr.length - 1;
                  return (
                    <Box key={d.day || i} flex="1" position="relative" ml={i ? "3px" : 0}>
                      <Box position="absolute" top={0} left="50%" w="1.5px" ml="-0.75px" h={major ? "18px" : "10px"} bg="currentColor" opacity={0.85} />
                      {major && dom > 0 && <Text position="absolute" top="20px" left="50%" transform="translateX(-50%)" fontFamily={FONT_NUM} fontSize="11px" fontWeight={500}>{dom}</Text>}
                    </Box>
                  );
                })}
              </Flex>
              <Flex justify="space-between" fontSize="xs" color={muted} mt={2} minH="16px">
                <Text>{data ? new Date(`${data.days[0].day}T12:00:00`).toLocaleDateString("es-EC", { month: "short", year: "numeric" }) : ""}</Text>
                <Text color={hover ? text : muted} fontWeight={hover ? "semibold" : "normal"}>
                  {hover
                    ? `${new Date(`${hover.day}T12:00:00`).toLocaleDateString("es-EC", { weekday: "short", day: "numeric", month: "short" })} · ${money(hover.total)}`
                    : bestDay && bestDay.total > 0 ? `Mejor día: ${new Date(`${bestDay.day}T12:00:00`).toLocaleDateString("es-EC", { day: "numeric", month: "short" })}, ${moneyShort(bestDay.total)}` : ""}
                </Text>
                <Text>Hoy</Text>
              </Flex>
            </Box>
          </Box>

          {/* Libreta de fiados */}
          <Box mt={{ base: 12, md: 16 }}>
            <Box position="relative" bg="#FBF9F1" color={INK} borderRadius="4px 10px 10px 4px" pl="84px" pr={{ base: 4, md: 6 }} pt="10px" pb="14px"
              boxShadow="0 22px 40px -22px rgba(0,0,0,0.55)" transform="rotate(-0.5deg)"
              backgroundImage="repeating-linear-gradient(to bottom, transparent 0 35px, rgba(96,140,190,0.35) 35px 36px)" backgroundPosition="0 46px">
              {/* margen rojo y espiral */}
              <Box position="absolute" top={0} bottom={0} left="64px" w="1.5px" bg="rgba(214,69,69,0.55)" />
              <Box position="absolute" top="6px" bottom="6px" left="-4px" w="30px"
                backgroundImage="radial-gradient(circle at 15px 18px, #FBF9F1 0 4px, transparent 4.5px), radial-gradient(circle at 15px 18px, #3C4643 0 7px, transparent 7.5px)" backgroundSize="30px 36px" backgroundRepeat="repeat-y" />

              <Flex align="center" justify="space-between" h="46px" gap={3}>
                <Text fontFamily={HAND} fontWeight={700} fontSize="34px" lineHeight="1">Fiados</Text>
                <Box position="relative" px={3}>
                  <svg width="100%" height="100%" viewBox="0 0 120 44" preserveAspectRatio="none" style={{ position: "absolute", inset: 0 }} fill="none" stroke={RED} strokeWidth="2" strokeLinecap="round">
                    <path d="M8 24C6 10 40 3 70 4s46 8 44 19-34 18-66 17S10 36 8 24z" />
                  </svg>
                  <Text fontFamily={HAND} fontWeight={700} fontSize="30px" lineHeight="44px" position="relative" px={2}>{data ? moneyShort(data.totalDebt) : "$0"}</Text>
                </Box>
              </Flex>

              {loading ? <Skeleton h="180px" /> : data.debtList.length === 0 ? (
                <Text fontFamily={HAND} fontSize="26px" lineHeight="36px">Nadie debe nada. 🎉</Text>
              ) : data.debtList.slice(0, 6).map((d) => {
                const age = Math.max(0, Math.floor((Date.now() - new Date(d.oldest).getTime()) / 86400000));
                const weeks = Math.min(15, Math.max(1, Math.floor(age / 7)));
                const old = age > 30;
                return (
                  <Flex key={d.name + d.amount + d.oldest} align="center" h="36px" gap={3}>
                    <Text fontFamily={HAND} fontSize="25px" fontWeight={500} lineHeight="36px" noOfLines={1} flex="1" minW={0}>{d.name}</Text>
                    <Box display={{ base: "none", sm: "block" }} title={`${age} días`}><Tally n={weeks} color={old ? RED : "#3C4643"} /></Box>
                    <Text fontFamily={HAND} fontSize="25px" fontWeight={700} lineHeight="36px" minW="76px" textAlign="right">{money(d.amount)}</Text>
                    <Box as="button" aria-label={`Recordar a ${d.name} por WhatsApp`} title="Recordar por WhatsApp" onClick={() => whatsapp(d)} disabled={(d.phone || "").replace(/\D/g, "").length < 10}
                      color={ACCENT} opacity={(d.phone || "").replace(/\D/g, "").length < 10 ? 0.3 : 1} _hover={{ transform: "scale(1.15)" }} transition="transform .15s" _focusVisible={{ outline: `2px solid ${ACCENT}` }}>
                      <MessageCircle size={20} />
                    </Box>
                  </Flex>
                );
              })}
              {data && data.debtList.length > 6 && <Text fontFamily={HAND} fontSize="22px" lineHeight="36px" opacity={0.7}>… y {data.debtList.length - 6} más</Text>}
              <Text fontFamily={HAND} fontSize="18px" lineHeight="36px" opacity={0.6}>un palito = una semana sin pagar</Text>
            </Box>
          </Box>
        </Box>

        {/* Ticket de caja */}
        <Box w={{ base: "full", lg: "340px" }} flexShrink={0} alignSelf={{ base: "stretch", lg: "flex-start" }} position={{ lg: "sticky" }} top={{ lg: "24px" }}>
          <Box
            bg={PAPER} color={INK} px={6} pt={6} pb={9}
            boxShadow="0 18px 40px -18px rgba(0,0,0,0.45)"
            sx={{ WebkitMask: "conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% / 16px 100%", mask: "conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50% / 16px 100%" }}
          >
            <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="22px" letterSpacing="-0.02em">Caja de hoy</Text>
            <Text fontFamily={FONT_NUM} fontSize="12px" opacity={0.7} mb={5}>
              {new Date().toLocaleDateString("es-EC", { day: "2-digit", month: "2-digit", year: "numeric" })} · {updated.toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit" })}
            </Text>
            {loading ? <Skeleton h="150px" /> : (
              <>
                <Flex direction="column" gap={2}>
                  <Leader label="Efectivo" value={money(data.byMethod.efectivo)} />
                  <Leader label="Transferencia" value={money(data.byMethod.transferencia)} />
                  <Leader label="Datafast" value={money(data.byMethod.datafast)} />
                </Flex>
                <Box borderTop="1.5px solid" borderColor={INK} my={3} />
                <Flex direction="column" gap={2}>
                  <Leader label="Cobrado" value={money(data.cobrado)} />
                  <Leader label="Egresos" value={`-${money(data.egresosHoy)}`} color={data.egresosHoy > 0 ? RED : INK} />
                </Flex>
                <Box borderTop="1.5px dashed" borderColor={INK} my={4} />
                <Text fontFamily={FONT_NUM} fontSize="12px" opacity={0.7}>CAJA NETA</Text>
                <Text fontFamily={FONT_HEAD} fontWeight={800} letterSpacing="-0.04em" lineHeight="1" fontSize="52px">{money(data.neto)}</Text>
                <Text fontFamily={FONT_NUM} fontSize="12px" mt={2} color={vsYesterday >= 0 ? "#00806B" : RED}>
                  {vsYesterday >= 0 ? "+" : "-"}{money(Math.abs(vsYesterday))} frente a ayer
                </Text>
                <Box borderTop="1px dotted" borderColor="rgba(22,35,31,0.4)" mt={5} pt={3}>
                  <Leader label="Ventas hoy" value={String(data.soldTodayCount)} />
                  <Box h={1} />
                  <Leader label="Por retirar" value={String(data.pendingCount)} />
                </Box>
                <Text fontFamily={FONT_NUM} fontSize="11px" opacity={0.6} mt={4}>Datafast se muestra bruto; el neto se confirma al conciliar.</Text>
              </>
            )}
          </Box>
        </Box>
      </Flex>
    </Box>
  );
};

export default AdminDashBoard;
