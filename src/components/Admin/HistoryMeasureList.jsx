import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../../api/supabase";
import {
  Box, Button, Input, Text, Flex, HStack, IconButton, Spinner, Switch, useColorModeValue,
  Modal, ModalOverlay, ModalContent, ModalHeader, ModalCloseButton, ModalBody,
} from "@chakra-ui/react";
import {
  Search as SearchIcon, ChevronLeft, ChevronRight, Users, ArrowLeft, Stamp, IdCard,
} from "lucide-react";

const ACCENT = "#00A88E";
const INK = "#16231F";
const AMBER = "#F2C94C";
const BRASS = "#C9B26B";
const MANILA = "#EADFB8";
const DIFF_BG = "#FAEEDA";
const DIFF_INK = "#633806";
const FONT_HEAD = "'Bricolage Grotesque', 'Segoe UI', system-ui, sans-serif";
const FONT_NUM = "'DM Mono', ui-monospace, Menlo, monospace";
const PAGE_SIZE = 10;
const FETCH_CAP = 1000;

const FIELDS = [
  { label: "Esf", key: "sphere" },
  { label: "Cil", key: "cylinder" },
  { label: "Eje", key: "axis" },
  { label: "Prisma", key: "prism" },
  { label: "ADD", key: "add" },
  { label: "AV VL", key: "av_vl" },
  { label: "AV VP", key: "av_vp" },
  { label: "DNP", key: "dnp" },
  { label: "ALT", key: "alt" },
];

const CLINICAL_FIELDS = [
  { key: "pt_ci", label: "C.I." },
  { key: "sexo", label: "Sexo" },
  { key: "pt_birthdate", label: "Fecha de nacimiento" },
  { key: "pt_age", label: "Edad" },
  { key: "pt_phone", label: "Teléfono" },
  { key: "pt_email", label: "Correo" },
  { key: "pt_address", label: "Dirección" },
  { key: "pt_city", label: "Ciudad" },
  { key: "pt_occupation", label: "Ocupación" },
  { key: "date", label: "Fecha de registro" },
];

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

const folderNo = (id) => `N.º ${String(id).padStart(6, "0")}`;
const initialsOf = (p) =>
  `${(p?.pt_firstname || "").trim()[0] || ""}${(p?.pt_lastname || "").trim()[0] || ""}`.toUpperCase();

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("es-EC", { day: "2-digit", month: "short", year: "numeric" }).replace(".", "") : "";

const fmtDateLong = (iso) =>
  iso ? new Date(iso).toLocaleDateString("es-EC", { day: "2-digit", month: "long", year: "numeric" }) : "";

const relLabel = (iso) => {
  const months = Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24 * 30.44));
  if (months < 1) return "Este mes";
  if (months < 12) return `Hace ${months} ${months === 1 ? "mes" : "meses"}`;
  const y = Math.floor(months / 12);
  return `Hace ${y} ${y === 1 ? "año" : "años"}`;
};

const cell = (m, key, side) => {
  const v = m?.[`${key}_${side}`];
  return v === null || v === undefined || String(v).trim() === "" ? "—" : String(v).trim();
};

const countChanges = (m, prev) => {
  if (!prev) return 0;
  let n = 0;
  FIELDS.forEach(({ key }) => {
    ["right", "left"].forEach((s) => {
      if (cell(m, key, s) !== cell(prev, key, s)) n += 1;
    });
  });
  return n;
};

const toNum = (v) => {
  const n = parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

// Gráfica pequeña: esfera OD y OI a lo largo del tiempo (de la más antigua a la más reciente)
const Spark = ({ measures, selectedIdx }) => {
  const asc = [...measures].reverse();
  const od = asc.map((m) => toNum(m.sphere_right));
  const oi = asc.map((m) => toNum(m.sphere_left));
  const all = [...od, ...oi].filter((v) => v !== null);
  if (asc.length < 2 || all.length < 2) {
    return <Text fontSize="12px" color="#5B6763">Con dos visitas o más verás aquí la evolución de la esfera.</Text>;
  }
  const mn = Math.min(...all) - 0.25;
  const mx = Math.max(...all) + 0.25;
  const W = 200;
  const H = 62;
  const x = (i) => 10 + (i * (W - 20)) / (asc.length - 1);
  const y = (v) => 6 + ((v - mx) / (mn - mx)) * (H - 12);
  const line = (arr) =>
    arr.map((v, i) => (v === null ? null : `${x(i)},${y(v)}`)).filter(Boolean).join(" ");
  const sel = asc.length - 1 - selectedIdx;
  const first = od.find((v) => v !== null);
  const last = [...od].reverse().find((v) => v !== null);
  return (
    <Box>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Evolución de la esfera en el tiempo">
        <polyline fill="none" stroke="#C98A12" strokeWidth="2" strokeDasharray="4 3" points={line(oi)} />
        <polyline fill="none" stroke={ACCENT} strokeWidth="2.5" points={line(od)} />
        {od.map((v, i) => v !== null && (
          <circle key={`d${i}`} cx={x(i)} cy={y(v)} r={i === sel ? 5 : 3} fill={i === sel ? ACCENT : "#FBFBF7"} stroke={ACCENT} strokeWidth="2" />
        ))}
      </svg>
      <Text fontSize="11px" color="#5B6763" lineHeight="1.4">
        Esfera <b style={{ color: ACCENT }}>OD</b> / <b style={{ color: "#C98A12" }}>OI</b>
        {first !== undefined && last !== undefined && ` · OD ${first.toFixed(2)} → ${last.toFixed(2)}`}
      </Text>
    </Box>
  );
};

const HistoryMeasureList = () => {
  useFonts();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selId = searchParams.get("p");

  const [allPatients, setAllPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [measures, setMeasures] = useState([]);
  const [patient, setPatient] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [visit, setVisit] = useState(0);
  const [compare, setCompare] = useState(true);
  const [isClinicalOpen, setIsClinicalOpen] = useState(false);

  // ---- Colores (la carpeta y el papel se adaptan al modo, el resto hereda el fondo de la app) ----
  const FOLDER = useColorModeValue("#00A88E", "#0B8573");
  const FOLDER_DEEP = useColorModeValue("#007F6B", "#06564A");
  const PAPER = useColorModeValue("#FBFBF7", "#F1EFE6");
  const CAB = useColorModeValue("#17453F", "#0C1F1D");
  const CAB_RIM = useColorModeValue("#0F2F2B", "#06100F");
  const rings = useColorModeValue("rgba(0,168,142,0.11)", "rgba(0,168,142,0.10)");
  const glow = useColorModeValue("rgba(0,168,142,0.10)", "rgba(0,168,142,0.12)");
  const muted = useColorModeValue("gray.600", "gray.400");
  const emptyBorder = useColorModeValue("rgba(0,168,142,0.4)", "rgba(0,168,142,0.35)");

  const stampKey = {
    h: "50px", px: 6, bg: FOLDER, color: "white", borderRadius: "10px", border: "2px solid", borderColor: FOLDER_DEEP,
    boxShadow: `0 5px 0 ${FOLDER_DEEP}`, fontFamily: FONT_HEAD, fontWeight: 800, letterSpacing: "-0.01em",
    transform: "rotate(-1deg)", transition: "transform .08s, box-shadow .08s",
    _hover: { bg: FOLDER, filter: "brightness(1.07)" },
    _active: { transform: "translateY(4px)", boxShadow: `0 1px 0 ${FOLDER_DEEP}` },
    _focusVisible: { boxShadow: `0 5px 0 ${FOLDER_DEEP}, 0 0 0 3px ${AMBER}` },
  };

  // ---- Lista de pacientes con medidas ----
  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        // Se ordena por la fecha real de la medida, así el último examen siempre aparece primero.
        const { data, error } = await supabase
          .from("rx_final")
          .select(`
            patient_id,
            created_at,
            patients:patients (id, pt_firstname, pt_lastname, pt_ci, pt_occupation, pt_phone, pt_age)
          `)
          .order("created_at", { ascending: false })
          .limit(FETCH_CAP);
        if (error) throw error;

        const map = new Map();
        (data || []).forEach((rx) => {
          const cur = map.get(rx.patient_id);
          if (cur) {
            cur.count += 1;
          } else {
            map.set(rx.patient_id, {
              id: rx.patient_id,
              count: 1,
              last_measure_at: rx.created_at,
              pt_firstname: rx.patients?.pt_firstname || "",
              pt_lastname: rx.patients?.pt_lastname || "",
              pt_ci: rx.patients?.pt_ci || "",
              pt_occupation: rx.patients?.pt_occupation || "",
              pt_phone: rx.patients?.pt_phone || "",
              pt_age: rx.patients?.pt_age,
            });
          }
        });
        setAllPatients(Array.from(map.values()));
      } catch (err) {
        console.error("Error cargando historial de medidas:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return allPatients;
    return allPatients.filter(
      (p) =>
        p.pt_firstname.toLowerCase().includes(term) ||
        p.pt_lastname.toLowerCase().includes(term) ||
        p.pt_ci.toLowerCase().includes(term) ||
        p.pt_phone.toLowerCase().includes(term)
    );
  }, [allPatients, search]);

  useEffect(() => { setPage(1); }, [search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // ---- Detalle del paciente elegido ----
  useEffect(() => {
    if (!selId) {
      setMeasures([]);
      setPatient(null);
      return undefined;
    }
    let cancelled = false;
    const loadDetail = async () => {
      setLoadingDetail(true);
      setVisit(0);
      try {
        const [mRes, pRes] = await Promise.all([
          supabase.from("rx_final").select("*").eq("patient_id", selId)
            .order("created_at", { ascending: false }).order("id", { ascending: false }),
          supabase.from("patients").select("*, users(firstname, lastname), branchs(name)").eq("id", selId).maybeSingle(),
        ]);
        if (cancelled) return;
        if (mRes.error) throw mRes.error;
        setMeasures(mRes.data || []);
        setPatient(pRes.data || null);
      } catch (err) {
        if (!cancelled) console.error("Error cargando historial:", err);
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    };
    loadDetail();
    return () => { cancelled = true; };
  }, [selId]);

  const openPatient = (id) => setSearchParams({ p: String(id) });
  const closePatient = () => setSearchParams({});

  const cur = measures[visit];
  const prev = measures[visit + 1];
  const showDiff = compare && !!prev;

  const patientName = patient ? `${patient.pt_firstname || ""} ${patient.pt_lastname || ""}`.trim() : "";

  return (
    <Box minHeight="100vh">
      <Box
        py={{ base: 4, md: 6 }} px={{ base: 2, md: 4 }} minH="calc(100vh - 64px)"
        backgroundImage={`radial-gradient(ellipse 60% 50% at 88% 0%, ${glow}, transparent 70%), repeating-radial-gradient(circle at 88% -6%, transparent 0 62px, ${rings} 62px 63px)`}
        backgroundAttachment="fixed"
      >
        <style>{`
          .cab-scroll::-webkit-scrollbar, .tl-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
          .cab-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.22); border-radius: 8px; }
          .tl-scroll::-webkit-scrollbar-thumb { background: rgba(22,35,31,0.25); border-radius: 8px; }
          @media (prefers-reduced-motion: reduce) { .folder-item { transition: none !important; } }
        `}</style>

        <Flex maxW="1500px" mx="auto" gap={{ base: 0, lg: 8 }} align="flex-start">
          {/* ================= CABINET ================= */}
          <Flex
            direction="column" flexShrink={0} w={{ base: "full", lg: "380px" }}
            display={{ base: selId ? "none" : "flex", lg: "flex" }}
            h={{ base: "calc(100vh - 120px)", lg: "calc(100vh - 118px)" }} minH="520px"
            bg={CAB} border="4px solid" borderColor={CAB_RIM} borderRadius="18px" overflow="hidden"
            boxShadow="0 30px 60px -28px rgba(0,0,0,0.65)"
            position={{ lg: "sticky" }} top={{ lg: "16px" }}
          >
            <Box px={4} pt={4} pb={4} borderBottom="2px solid" borderColor={CAB_RIM} bg="rgba(255,255,255,0.03)">
              <Flex align="center" gap={2} mb={3} color="white">
                <Users size={18} />
                <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="20px" letterSpacing="-0.02em">Historial de medidas</Text>
                <Text ml="auto" fontFamily={FONT_NUM} fontSize="13px" opacity={0.75}>
                  {filtered.length}
                </Text>
              </Flex>
              <Box p="5px" borderRadius="6px" bg={BRASS} boxShadow="inset 0 1px 0 rgba(255,255,255,0.45), 0 2px 4px rgba(0,0,0,0.4)">
                <Flex align="center" bg="#F6EFD9" borderRadius="3px" px={3} h="44px" gap={2}>
                  <SearchIcon size={16} color="#7A6E4A" />
                  <Input
                    aria-label="Buscar paciente"
                    placeholder="Nombre, cédula o teléfono"
                    value={search} onChange={(e) => setSearch(e.target.value)}
                    variant="unstyled" color={INK} fontSize="16px" fontFamily={FONT_HEAD} fontWeight={500}
                    _placeholder={{ color: "rgba(22,35,31,0.4)" }}
                  />
                </Flex>
              </Box>
            </Box>

            <Box className="cab-scroll" flex="1" overflowY="auto" px={4} pt="30px" pb={4}>
              {loading ? (
                <Flex justify="center" py={16}><Spinner color="white" /></Flex>
              ) : pageItems.length === 0 ? (
                <Text textAlign="center" color="whiteAlpha.700" py={12} fontSize="15px">
                  {search ? `No hay carpetas para "${search}".` : "Aún no hay medidas registradas."}
                </Text>
              ) : (
                pageItems.map((pt, i) => {
                  const sel = String(selId) === String(pt.id);
                  return (
                    <Box
                      key={pt.id} className="folder-item" role="button" tabIndex={0} aria-pressed={sel}
                      onClick={() => openPatient(pt.id)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPatient(pt.id); } }}
                      position="relative" cursor="pointer" outline="none"
                      mt={i === 0 ? 0 : "20px"} zIndex={sel ? 3 : 1}
                      ml={sel ? "14px" : 0} mr={sel ? "-6px" : 0}
                      transition="transform .15s, margin .15s"
                      _hover={{ transform: sel ? "none" : "translateY(-3px)" }}
                      _focusVisible={{ boxShadow: `0 0 0 3px ${AMBER}`, borderRadius: "8px" }}
                    >
                      <Flex
                        position="absolute" top="-17px" left={`${(i % 3) * 30 + 6}%`} h="18px" px={3} align="center"
                        bg={sel ? FOLDER : MANILA} color={sel ? "white" : "#6B5E34"} borderTopRadius="7px"
                        fontFamily={FONT_NUM} fontSize="11px" fontWeight={500}
                      >
                        {folderNo(pt.id)}
                      </Flex>
                      <Flex
                        bg={sel ? PAPER : MANILA} borderRadius="3px 10px 10px 10px" px={3} py="10px" align="center" gap={3}
                        borderLeft="5px solid" borderLeftColor={sel ? FOLDER : "#CDBF8E"}
                        boxShadow="0 3px 6px -3px rgba(0,0,0,0.55)"
                      >
                        <Flex
                          boxSize="40px" flexShrink={0} align="center" justify="center" borderRadius="8px"
                          bg="rgba(22,35,31,0.08)" color={INK} fontFamily={FONT_HEAD} fontWeight={800} fontSize="16px"
                        >
                          {initialsOf(pt) || "··"}
                        </Flex>
                        <Box flex="1" minW={0}>
                          <Text noOfLines={1} color={INK} fontFamily={FONT_HEAD} fontWeight={800} fontSize="16px" letterSpacing="-0.01em">
                            {pt.pt_firstname} {pt.pt_lastname}
                          </Text>
                          <Text noOfLines={1} color="#5B6763" fontFamily={FONT_NUM} fontSize="12px">
                            Última: {fmtDate(pt.last_measure_at)}
                          </Text>
                        </Box>
                        <Flex
                          flexShrink={0} direction="column" align="center" justify="center" lineHeight="1" boxSize="38px" borderRadius="full"
                          bg={ACCENT} color="white" title={`${pt.count} visita${pt.count !== 1 ? "s" : ""} con medidas`}
                        >
                          <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="15px">{pt.count}</Text>
                          <Text fontSize="8px">{pt.count === 1 ? "visita" : "visitas"}</Text>
                        </Flex>
                      </Flex>
                    </Box>
                  );
                })
              )}
            </Box>

            <Flex align="center" justify="space-between" px={4} py={3} borderTop="2px solid" borderColor={CAB_RIM} bg="rgba(0,0,0,0.18)" gap={3}>
              <IconButton
                icon={<ChevronLeft size={18} />} aria-label="Cajón anterior" size="sm" borderRadius="full"
                bg="rgba(255,255,255,0.12)" color="white" _hover={{ bg: "rgba(255,255,255,0.22)" }}
                isDisabled={page <= 1} onClick={() => setPage((x) => Math.max(1, x - 1))}
              />
              <Box textAlign="center">
                <Box mx="auto" mb="6px" w="70px" h="7px" borderRadius="full" bg={BRASS} boxShadow="inset 0 1px 0 rgba(255,255,255,0.5), 0 2px 3px rgba(0,0,0,0.5)" />
                <Text color="white" fontFamily={FONT_NUM} fontSize="13px">Cajón {page} de {totalPages}</Text>
              </Box>
              <IconButton
                icon={<ChevronRight size={18} />} aria-label="Cajón siguiente" size="sm" borderRadius="full"
                bg="rgba(255,255,255,0.12)" color="white" _hover={{ bg: "rgba(255,255,255,0.22)" }}
                isDisabled={page >= totalPages} onClick={() => setPage((x) => Math.min(totalPages, x + 1))}
              />
            </Flex>
          </Flex>

          {/* ================= EXPEDIENTE ================= */}
          <Box flex="1" minW={0} display={{ base: selId ? "block" : "none", lg: "block" }}>
            {!selId ? (
              <Flex
                direction="column" align="center" justify="center" textAlign="center" gap={4}
                minH={{ lg: "calc(100vh - 118px)" }} border="2px dashed" borderColor={emptyBorder}
                borderRadius="20px" p={8}
              >
                <Box position="relative" w="170px" h="120px" aria-hidden="true">
                  <Box position="absolute" left="14px" top="0" w="70px" h="22px" bg={FOLDER} borderTopRadius="8px" />
                  <Box position="absolute" left={0} right={0} top="16px" bottom={0} bg={FOLDER} borderRadius="4px 14px 14px 14px" boxShadow="0 18px 30px -16px rgba(0,0,0,0.55)" />
                  <Box position="absolute" left="8px" right="8px" top="26px" bottom="6px" bg={PAPER} borderRadius="6px" />
                  <Box position="absolute" left="8px" right="8px" top="44px" bottom={0} bg={FOLDER} opacity={0.92} borderRadius="0 0 12px 12px" transform="skewY(-3deg)" transformOrigin="left" />
                </Box>
                <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="26px" letterSpacing="-0.02em">Abre una carpeta del cabinet</Text>
                <Text maxW="380px" color={muted} fontSize="15px">
                  Elige un paciente de la izquierda para ver todas sus visitas, comparar una receta con la anterior y seguir cómo cambia su graduación.
                </Text>
              </Flex>
            ) : (
              <Box position="relative" pt="38px">
                <Button
                  display={{ base: "inline-flex", lg: "none" }} size="sm" variant="ghost" leftIcon={<ArrowLeft size={16} />}
                  position="absolute" top="-4px" left={0} onClick={closePatient}
                >
                  Volver al cabinet
                </Button>
                <Flex
                  position="absolute" top="0" left="26px" h="40px" px={5} align="center" bg={FOLDER} color="white"
                  borderTopRadius="14px" fontFamily={FONT_HEAD} fontWeight={800} fontSize="15px" display={{ base: "none", lg: "flex" }}
                >
                  {patient ? folderNo(patient.id) : "…"} · {measures.length} visita{measures.length !== 1 ? "s" : ""}
                </Flex>

                <Box
                  bg={FOLDER} borderRadius={{ base: "20px", lg: "4px 20px 20px 20px" }} p={{ base: 2, md: 3 }} mt={{ base: 2, lg: 0 }}
                  boxShadow="0 30px 60px -28px rgba(0,0,0,0.6)"
                  h={{ lg: "calc(100vh - 156px)" }} minH={{ lg: "500px" }} display="flex"
                >
                  <Flex
                    direction="column" position="relative" bg={PAPER} color={INK} borderRadius="10px" flex="1" minW={0} minH={0}
                    px={{ base: 4, md: 7 }} pt={{ base: 5, md: 5 }} pb={{ base: 5, md: 5 }} overflow={{ lg: "hidden" }}
                  >
                    {loadingDetail ? (
                      <Flex flex="1" align="center" justify="center" py={16}><Spinner color={ACCENT} /></Flex>
                    ) : (
                      <>
                        {/* Encabezado */}
                        <Flex align="center" gap={4} mb={4} flexWrap="wrap">
                          <Flex
                            boxSize="52px" flexShrink={0} align="center" justify="center" borderRadius="10px" bg="#EEF1EE"
                            fontFamily={FONT_HEAD} fontWeight={800} fontSize="20px"
                          >
                            {initialsOf(patient) || "··"}
                          </Flex>
                          <Box flex="1" minW="180px">
                            <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize={{ base: "24px", lg: "28px" }} letterSpacing="-0.03em" lineHeight="1.1" noOfLines={1}>
                              {patientName || "Paciente"}
                            </Text>
                            <Text fontFamily={FONT_NUM} fontSize="13px" color="#5B6763" noOfLines={1}>
                              {patient?.pt_ci || "Sin C.I."}
                              {patient?.pt_age !== null && patient?.pt_age !== undefined && patient?.pt_age !== "" ? ` · ${patient.pt_age} años` : ""}
                              {patient?.pt_phone ? ` · ${patient.pt_phone}` : ""}
                            </Text>
                          </Box>
                          <Button
                            size="sm" variant="outline" leftIcon={<IdCard size={16} />} borderColor="rgba(22,35,31,0.3)" color={INK}
                            _hover={{ bg: "rgba(22,35,31,0.06)" }} onClick={() => setIsClinicalOpen(true)}
                          >
                            Ver ficha
                          </Button>
                        </Flex>

                        {measures.length === 0 ? (
                          <Flex flex="1" direction="column" align="center" justify="center" gap={4} textAlign="center" py={10}>
                            <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="22px">Este paciente aún no tiene medidas</Text>
                            <Button {...stampKey} leftIcon={<Stamp size={18} />} onClick={() => navigate(`/measures-final/${selId}`)}>
                              Registrar primera medida
                            </Button>
                          </Flex>
                        ) : (
                          <Flex flex="1" minH={0} gap={{ base: 3, lg: 6 }} direction={{ base: "column", lg: "row" }}>
                            {/* ----- Línea de tiempo ----- */}
                            <Box flexShrink={0} w={{ lg: "176px" }} minW={0} display="flex" flexDirection="column" minH={0}>
                              <Text fontSize="12px" color="#5B6763" mb={2}>Línea de tiempo</Text>
                              <Box className="tl-scroll" position="relative" flex="1" minH={0} overflowY={{ lg: "auto" }} overflowX={{ base: "auto", lg: "hidden" }} pr={{ lg: 1 }}>
                                <Box display={{ base: "none", lg: "block" }} position="absolute" left="13px" top="16px" bottom="16px" w="2px" bg="rgba(22,35,31,0.15)" />
                                <Flex direction={{ base: "row", lg: "column" }} gap={{ base: 2, lg: 0 }}>
                                  {measures.map((m, i) => {
                                    const on = i === visit;
                                    const changes = countChanges(m, measures[i + 1]);
                                    const isFirst = i === measures.length - 1;
                                    return (
                                      <Flex
                                        as="button" key={m.id} type="button" onClick={() => setVisit(i)} aria-pressed={on}
                                        gap="9px" align="flex-start" textAlign="left" flexShrink={0}
                                        p="8px 8px" borderRadius="10px" border="1px solid"
                                        borderColor={on ? "rgba(22,35,31,0.25)" : "transparent"}
                                        bg={on ? "rgba(22,35,31,0.07)" : "transparent"}
                                        _hover={{ bg: "rgba(22,35,31,0.06)" }}
                                        _focusVisible={{ boxShadow: `0 0 0 3px ${AMBER}`, outline: "none" }}
                                        position="relative"
                                      >
                                        <Box
                                          mt="3px" boxSize="12px" flexShrink={0} borderRadius="full" border="2px solid" borderColor={ACCENT}
                                          bg={on ? ACCENT : PAPER} zIndex={1} ml="2px"
                                        />
                                        <Box>
                                          <Text fontSize="13px" fontWeight={600} lineHeight="1.25" whiteSpace="nowrap">{fmtDate(m.created_at)}</Text>
                                          <Text fontSize="11px" color="#5B6763" whiteSpace="nowrap">
                                            {isFirst && measures.length > 1 ? "Primera medida" : i === 0 ? "Más reciente" : relLabel(m.created_at)}
                                          </Text>
                                          {!isFirst && (
                                            <Text
                                              as="span" display="inline-block" mt="3px" fontSize="11px" px="6px" borderRadius="6px"
                                              bg={changes ? DIFF_BG : "rgba(22,35,31,0.06)"} color={changes ? DIFF_INK : "#5B6763"} whiteSpace="nowrap"
                                            >
                                              {changes ? `${changes} cambio${changes !== 1 ? "s" : ""}` : "Sin cambios"}
                                            </Text>
                                          )}
                                        </Box>
                                      </Flex>
                                    );
                                  })}
                                </Flex>
                              </Box>
                            </Box>

                            {/* ----- Receta ----- */}
                            <Flex direction="column" flex="1" minW={0} minH={0} borderLeft={{ lg: "1px dashed rgba(22,35,31,0.3)" }} pl={{ lg: 6 }}>
                              <Flex justify="space-between" align="center" gap={3} mb={3} flexWrap="wrap">
                                <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="20px" letterSpacing="-0.02em">
                                  Receta del {fmtDateLong(cur?.created_at)}
                                </Text>
                                {prev && (
                                  <Flex as="label" align="center" gap={2} fontSize="13px" color="#5B6763" cursor="pointer">
                                    <Switch colorScheme="teal" isChecked={compare} onChange={(e) => setCompare(e.target.checked)} />
                                    Comparar con la visita anterior
                                  </Flex>
                                )}
                              </Flex>

                              {/* Tabla OD / OI */}
                              <Box overflowX="auto">
                                <Box minW="560px">
                                  <Box display="grid" gridTemplateColumns="34px repeat(9, minmax(0, 1fr))" gap="2px" fontSize="11px" color="#5B6763" textAlign="center" pb="4px">
                                    <Box />
                                    {FIELDS.map(({ label, key }) => <Box key={key}>{label}</Box>)}
                                  </Box>
                                  {[{ eye: "OD", side: "right" }, { eye: "OI", side: "left" }].map(({ eye, side }) => (
                                    <Box key={eye} display="grid" gridTemplateColumns="34px repeat(9, minmax(0, 1fr))" gap="2px" alignItems="center" mb="2px">
                                      <Text fontWeight={700} color={ACCENT} fontSize="14px">{eye}</Text>
                                      {FIELDS.map(({ key }) => {
                                        const v = cell(cur, key, side);
                                        const before = prev ? cell(prev, key, side) : null;
                                        const changed = showDiff && before !== v;
                                        return (
                                          <Box
                                            key={key} textAlign="center" py="9px" fontFamily={FONT_NUM} fontSize="15px"
                                            title={changed ? `Antes: ${before}` : undefined}
                                            bg={changed ? DIFF_BG : "transparent"} color={changed ? DIFF_INK : INK}
                                            borderRadius={changed ? "6px" : 0} fontWeight={changed ? 500 : 400}
                                            borderBottom={changed ? "none" : "2px dotted rgba(22,35,31,0.22)"}
                                          >
                                            {v}
                                          </Box>
                                        );
                                      })}
                                    </Box>
                                  ))}
                                </Box>
                              </Box>
                              {showDiff && (
                                <Text fontSize="11px" color="#5B6763" mt="4px">
                                  En ámbar lo que cambió desde el {fmtDate(prev.created_at)}. Pasa el mouse sobre un valor para ver el anterior.
                                </Text>
                              )}

                              {/* Evolución + diagnóstico + capacidad visual */}
                              <Box
                                mt={4} display="grid" gap={4} flex="1" minH={0}
                                gridTemplateColumns={{ base: "1fr", md: "220px minmax(0,1fr) minmax(0,1fr)" }}
                                alignContent="start"
                              >
                                <Box><Spark measures={measures} selectedIdx={visit} /></Box>
                                <Box bg="rgba(22,35,31,0.05)" borderRadius="10px" p={3} minH="84px" maxH={{ lg: "150px" }} overflowY="auto">
                                  <Text fontSize="11px" color="#5B6763" mb="2px">Diagnóstico</Text>
                                  <Text fontSize="14px" lineHeight="1.45">{cur?.diagnosis || "—"}</Text>
                                </Box>
                                <Box bg="rgba(22,35,31,0.05)" borderRadius="10px" p={3} minH="84px" maxH={{ lg: "150px" }} overflowY="auto">
                                  <Text fontSize="11px" color="#5B6763" mb="2px">Capacidad visual</Text>
                                  <Box fontSize="14px" lineHeight="1.5">
                                    {cur?.near_vision_line && <Text>Jaeger: J{String(cur.near_vision_line).replace("J", "")}</Text>}
                                    {cur?.far_vision && <Text>Visión lejana: {cur.far_vision}</Text>}
                                    {cur?.color_perception !== null && cur?.color_perception !== undefined && (
                                      <Text>
                                        Colores: {cur.color_perception ? "distingue bien" : `dificultad (${cur.color_issues || "—"})`}
                                      </Text>
                                    )}
                                    {!cur?.near_vision_line && !cur?.far_vision && (cur?.color_perception === null || cur?.color_perception === undefined) && <Text>—</Text>}
                                  </Box>
                                </Box>
                              </Box>

                              <Flex justify="flex-end" mt={3} pt={3} borderTop="1px dashed rgba(22,35,31,0.3)">
                                <Button {...stampKey} leftIcon={<Stamp size={18} />} onClick={() => navigate(`/measures-final/${selId}`)}>
                                  Nueva medida para {patient?.pt_firstname || "el paciente"}
                                </Button>
                              </Flex>
                            </Flex>
                          </Flex>
                        )}
                      </>
                    )}
                  </Flex>
                </Box>
              </Box>
            )}
          </Box>
        </Flex>
      </Box>

      {/* Ficha completa del paciente */}
      <Modal isOpen={isClinicalOpen} onClose={() => setIsClinicalOpen(false)} size={{ base: "full", md: "xl" }} isCentered>
        <ModalOverlay />
        <ModalContent bg={PAPER} color={INK} borderRadius={{ base: 0, md: "20px" }}>
          <ModalHeader fontFamily={FONT_HEAD} fontWeight={800}>Ficha — {patientName}</ModalHeader>
          <ModalCloseButton />
          <ModalBody pb={6}>
            <Box display="grid" gridTemplateColumns={{ base: "1fr", sm: "1fr 1fr" }} gap={4} mb={4}>
              {CLINICAL_FIELDS.map(({ key, label }) => (
                <Box key={key}>
                  <Text fontSize="12px" color="#5B6763" mb="2px">{label}</Text>
                  <Text fontSize="15px" borderBottom="2px dotted rgba(22,35,31,0.22)" pb="2px">{patient?.[key] || "—"}</Text>
                </Box>
              ))}
            </Box>
            <Box mb={3}>
              <Text fontSize="12px" color="#5B6763" mb="2px">Razón de consulta</Text>
              <Text fontSize="15px">{patient?.pt_consultation_reason || "—"}</Text>
            </Box>
            <Box mb={3}>
              <Text fontSize="12px" color="#5B6763" mb="2px">Recomendaciones</Text>
              <Text fontSize="15px">{patient?.pt_recommendations || "—"}</Text>
            </Box>
            <HStack spacing={3} mt={4} pt={4} borderTop="1px dashed rgba(22,35,31,0.3)" flexWrap="wrap" fontSize="13px">
              <Text px={3} py={1} borderRadius="full" bg={patient?.pt_data_consent ? "#D8F3EC" : "#FBE0E0"} color={patient?.pt_data_consent ? "#04503F" : "#7A1F1F"}>
                {patient?.pt_data_consent ? "Consentimiento de datos ✓" : "Sin consentimiento de datos"}
              </Text>
              {patient?.branchs?.name && <Text px={3} py={1} borderRadius="full" bg="rgba(22,35,31,0.08)">Registrado en {patient.branchs.name}</Text>}
              {patient?.users && <Text px={3} py={1} borderRadius="full" bg="rgba(22,35,31,0.08)">Por {patient.users.firstname} {patient.users.lastname}</Text>}
            </HStack>
          </ModalBody>
        </ModalContent>
      </Modal>
    </Box>
  );
};

export default HistoryMeasureList;
