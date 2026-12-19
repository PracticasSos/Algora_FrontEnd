import { useEffect, useState, useCallback } from "react";
import { supabase } from "../../../api/supabase";
import {
  Box, Container, Heading, Text, Flex, HStack, VStack, Icon, Badge, Select,
  SimpleGrid, useColorModeValue, Spinner, Input, FormControl, FormLabel,
  Table, Thead, Tbody, Tr, Th, Td,
} from "@chakra-ui/react";
import {
  DollarSign, Banknote, ArrowLeftRight, CreditCard, TrendingDown, Scale, CheckCircle2, AlertTriangle,
} from "lucide-react";
import SmartHeader from "../../header/SmartHeader";

const ACCENT = "#00A88E";
const METHODS = [
  { key: "efectivo", label: "Efectivo", icon: Banknote, color: "#00A88E" },
  { key: "transferencia", label: "Transferencia", icon: ArrowLeftRight, color: "#2B6CB0" },
  { key: "datafast", label: "Datafast", icon: CreditCard, color: "#805AD5" },
];
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

const todayStr = () => new Date().toLocaleDateString("en-CA");

const formatMoney = (value) => {
  const n = parseFloat(value);
  if (isNaN(n)) return "$0.00";
  return `$${n.toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const emptyMethods = () => ({ efectivo: 0, transferencia: 0, datafast: 0 });

const getMonthRange = (monthName) => {
  const idx = MONTHS.indexOf(monthName);
  if (idx === -1) return { since: "", till: "" };
  const year = new Date().getFullYear();
  const mm = String(idx + 1).padStart(2, "0");
  const lastDay = new Date(year, idx + 1, 0).getDate();
  return { since: `${year}-${mm}-01`, till: `${year}-${mm}-${lastDay}` };
};

const CashClousure = () => {
  const [branches, setBranches] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState("");
  const [since, setSince] = useState(todayStr());
  const [till, setTill] = useState(todayStr());
  const [month, setMonth] = useState("");
  const [loading, setLoading] = useState(false);

  const [sales, setSales] = useState([]);
  const [abonos, setAbonos] = useState([]);
  const [egresos, setEgresos] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [refunds, setRefunds] = useState([]);

  useEffect(() => {
    fetchBranches();
  }, []);

  useEffect(() => {
    if (selectedBranch && since && till) fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBranch, since, till]);

  const fetchBranches = async () => {
    const { data, error } = await supabase.from("branchs").select("id, name");
    if (!error) {
      setBranches(data || []);
      if (data && data.length > 0) setSelectedBranch(data[0].id);
    }
  };

  const handleMonthChange = (value) => {
    setMonth(value);
    const range = getMonthRange(value);
    setSince(range.since);
    setTill(range.till);
  };

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      // Los límites se calculan en hora LOCAL y se convierten a UTC de
      // verdad — así una venta/abono de la noche no se "escapa" al día
      // siguiente al comparar contra la hora del servidor.
      const rangeStartUTC = new Date(`${since}T00:00:00`).toISOString();
      const rangeEndUTC = new Date(`${till}T23:59:59.999`).toISOString();

      const [salesRes, abonosRes, egresosRes, settlementsRes, refundsRes] = await Promise.all([
        supabase
          .from("sales")
          .select("id, total, balance, credit, payment_in, is_refund, date, patients(pt_firstname, pt_lastname)")
          .eq("branchs_id", selectedBranch)
          .gte("date", since)
          .lte("date", till),
        supabase
          .from("abono_payments")
          .select("id, sale_id, amount, payment_method, paid_at, sales!inner(branchs_id, patients(pt_firstname, pt_lastname))")
          .eq("sales.branchs_id", selectedBranch)
          .gte("paid_at", rangeStartUTC)
          .lte("paid_at", rangeEndUTC),
        supabase
          .from("egresos")
          .select("id, value, payment_in, date, specification")
          .eq("branchs_id", selectedBranch)
          .gte("date", since)
          .lte("date", till),
        supabase
          .from("datafast_settlements")
          .select("*")
          .eq("branchs_id", selectedBranch)
          .gte("settlement_date", since)
          .lte("settlement_date", till),
        supabase
          .from("refunds")
          .select("id, refund_amount, payment_method, refund_date, sales!inner(branchs_id, patients(pt_firstname, pt_lastname))")
          .eq("sales.branchs_id", selectedBranch)
          .gte("refund_date", rangeStartUTC)
          .lte("refund_date", rangeEndUTC),
      ]);

      setSales(salesRes.data || []);
      setAbonos(abonosRes.data || []);
      setEgresos(egresosRes.data || []);
      setSettlements(settlementsRes.data || []);
      setRefunds(refundsRes.data || []);
    } catch (err) {
      console.error("Error cargando el consultar cierre:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedBranch, since, till]);

  // Mismo criterio que en Cierre Diario: el ingreso real es lo que
  // efectivamente se cobró en cada venta (balance), no el total facturado.
  // Mismo criterio que en Cierre Diario: "Ventas" ahora es solo
  // informativo, el dinero real (venga de cuando se vendió o de un
  // retiro/abono posterior) viene únicamente de abono_payments.
  let ventasCount = 0;
  let ventasTotalSinCobrar = 0;
  sales.filter((s) => !s.is_refund).forEach((s) => {
    ventasCount += 1;
    ventasTotalSinCobrar += Number(s.total) || 0;
  });

  const abonosPorMetodo = emptyMethods();
  abonos.forEach((a) => {
    const method = (a.payment_method || "").toLowerCase();
    if (method in abonosPorMetodo) abonosPorMetodo[method] += Number(a.amount) || 0;
  });

  // Abonos agrupados por venta — para mostrar, junto a cada venta, cuánto
  // se pagó en cada método (en vez de un solo total con un solo método).
  const abonosPorVenta = {};
  abonos.forEach((a) => {
    if (!a.sale_id) return;
    if (!abonosPorVenta[a.sale_id]) abonosPorVenta[a.sale_id] = [];
    abonosPorVenta[a.sale_id].push(a);
  });
  Object.values(abonosPorVenta).forEach((list) => list.sort((a, b) => new Date(a.paid_at) - new Date(b.paid_at)));

  // IDs de los abonos "iniciales" (el primero de cada venta) — se usan
  // para no repetirlos en la tabla de Abonos, ya que esos se muestran en
  // Ventas del período.
  const initialAbonoIds = new Set(
    Object.values(abonosPorVenta).map((list) => list[0]?.id).filter(Boolean)
  );

  const egresosPorMetodo = emptyMethods();
  egresos.forEach((e) => {
    const method = (e.payment_in || "").toLowerCase();
    if (method in egresosPorMetodo) egresosPorMetodo[method] += Number(e.value) || 0;
  });

  const refundsPorMetodo = emptyMethods();
  refunds.forEach((r) => {
    const method = (r.payment_method || "").toLowerCase();
    if (method in refundsPorMetodo) refundsPorMetodo[method] += Number(r.refund_amount) || 0;
  });

  const datafastGross = abonosPorMetodo.datafast;
  // El valor real de Datafast en un rango es la suma de todas las
  // conciliaciones guardadas día por día — esto es lo que de verdad llegó
  // al banco, no lo que muestran las ventas en bruto.
  // Datafast se evalúa DÍA por día: si el día está conciliado (y el bruto
  // guardado coincide con lo cobrado ese día) cuenta el monto real; si no,
  // cuenta lo cobrado en bruto. Así un día sin conciliar o con un cobro
  // nuevo nunca desaparece de la caja.
  const localDayOf = (iso) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const datafastGrossByDay = {};
  abonos.forEach((a) => {
    if ((a.payment_method || "").toLowerCase() !== "datafast") return;
    const day = localDayOf(a.paid_at);
    datafastGrossByDay[day] = (datafastGrossByDay[day] || 0) + (Number(a.amount) || 0);
  });
  const settlementByDay = {};
  settlements.forEach((st) => { settlementByDay[st.settlement_date] = st; });
  let datafastNet = 0;
  let daysReconciled = 0;
  const daysWithSales = Object.keys(datafastGrossByDay).length;
  Object.entries(datafastGrossByDay).forEach(([day, gross]) => {
    const st = settlementByDay[day];
    if (st && Math.abs((Number(st.gross_amount) || 0) - gross) < 0.005) {
      datafastNet += Number(st.net_amount) || 0;
      daysReconciled += 1;
    } else {
      datafastNet += gross;
    }
  });
  const fullyReconciled = daysWithSales > 0 && daysReconciled >= daysWithSales;

  const balancePorMetodo = {
    efectivo: abonosPorMetodo.efectivo - egresosPorMetodo.efectivo - refundsPorMetodo.efectivo,
    transferencia: abonosPorMetodo.transferencia - egresosPorMetodo.transferencia - refundsPorMetodo.transferencia,
    datafast: datafastNet - egresosPorMetodo.datafast - refundsPorMetodo.datafast,
  };
  const balanceTotal = balancePorMetodo.efectivo + balancePorMetodo.transferencia + balancePorMetodo.datafast;

  const totalAbonos = abonosPorMetodo.efectivo + abonosPorMetodo.transferencia + abonosPorMetodo.datafast;
  const totalEgresos = egresosPorMetodo.efectivo + egresosPorMetodo.transferencia + egresosPorMetodo.datafast;
  const totalRefunds = refundsPorMetodo.efectivo + refundsPorMetodo.transferencia + refundsPorMetodo.datafast;

  const cardBg = useColorModeValue("white", "gray.700");
  const inputBg = useColorModeValue("gray.50", "gray.700");
  const borderColor = useColorModeValue("gray.200", "gray.600");
  const subtitleColor = useColorModeValue("gray.500", "gray.400");
  const sectionIconBg = useColorModeValue("#E6FBF6", "rgba(0,168,142,0.15)");

  const SectionTitle = ({ icon, children }) => (
    <Flex align="center" gap={3} mb={4}>
      <Flex align="center" justify="center" boxSize="30px" borderRadius="10px" bg={sectionIconBg} color={ACCENT} flexShrink={0}>
        <Icon as={icon} boxSize="15px" />
      </Flex>
      <Text fontWeight="bold" fontSize="sm" letterSpacing="wide" textTransform="uppercase" color={ACCENT} whiteSpace="nowrap">
        {children}
      </Text>
      <Box flex="1" h="1px" bgGradient={`linear(to-r, ${sectionIconBg}, transparent)`} />
    </Flex>
  );

  const MethodCard = ({ method, abonosVal, egresosVal, refundsVal, balance, isDatafast }) => (
    <Box p={4} borderRadius="14px" bg={inputBg} border={`1px solid ${borderColor}`}>
      <HStack spacing={2} mb={2}>
        <Icon as={method.icon} boxSize="16px" color={method.color} />
        <Text fontWeight="bold" fontSize="sm">{method.label}</Text>
      </HStack>
      <VStack align="stretch" spacing={1} fontSize="xs" color={subtitleColor} mb={2}>
        <Flex justify="space-between"><Text>Cobrado (venta + abonos)</Text><Text fontWeight="medium">{formatMoney(abonosVal)}</Text></Flex>
        <Flex justify="space-between"><Text>Egresos</Text><Text fontWeight="medium" color="red.400">-{formatMoney(egresosVal)}</Text></Flex>
        {refundsVal > 0 && (
          <Flex justify="space-between"><Text>Reembolsos</Text><Text fontWeight="medium" color="red.400">-{formatMoney(refundsVal)}</Text></Flex>
        )}
        {isDatafast && (
          <Flex justify="space-between"><Text>Comisión banco</Text><Text fontWeight="medium" color="orange.400">-{formatMoney(datafastGross - datafastNet)}</Text></Flex>
        )}
      </VStack>
      <Box pt={2} borderTop={`1px solid ${borderColor}`}>
        <Text fontSize="xs" color={subtitleColor}>Balance</Text>
        <Text fontWeight="800" fontSize="lg" color={method.color}>{formatMoney(balance)}</Text>
      </Box>
    </Box>
  );

  return (
    <Box minHeight="100vh" bgGradient={useColorModeValue("linear(to-br, gray.50, teal.50)", "linear(to-br, gray.900, #0d1f1c)")}>
      <SmartHeader moduleSpecificButton={null} />

      <Container maxW="1150px" py={8} px={{ base: 3, md: 6 }}>
        <Box
          borderRadius="24px"
          bg={cardBg}
          border={`1px solid ${borderColor}`}
          boxShadow={useColorModeValue("0 20px 45px -20px rgba(0,168,142,0.25)", "0 20px 45px -20px rgba(0,168,142,0.35)")}
          overflow="hidden"
        >
          <Box h="5px" bgGradient="linear(to-r, #00A88E, #2DD4BF, #00A88E)" />
          <Box p={{ base: 5, md: 8 }}>
            <HStack spacing={3} mb={6}>
              <Flex align="center" justify="center" boxSize="44px" borderRadius="14px" bgGradient="linear(to-br, #00A88E, #00786A)" color="white" boxShadow="0 6px 16px -4px rgba(0,168,142,0.5)">
                <Icon as={Scale} boxSize="20px" />
              </Flex>
              <VStack align="start" spacing={0}>
                <Heading size="lg" fontWeight="800" color={useColorModeValue("gray.800", "white")} letterSpacing="tight">
                  Consultar Cierre
                </Heading>
                <Text fontSize="xs" color={subtitleColor}>Revisa el balance de cualquier rango de fechas</Text>
              </VStack>
            </HStack>

            <SimpleGrid columns={{ base: 1, md: 4 }} spacing={4} mb={6}>
              <FormControl>
                <FormLabel fontSize="xs" color={subtitleColor}>Sucursal</FormLabel>
                <Select
                  placeholder="Seleccione"
                  value={selectedBranch}
                  onChange={(e) => setSelectedBranch(e.target.value)}
                  borderRadius="10px"
                  bg={inputBg}
                  borderColor={borderColor}
                  _focus={{ borderColor: ACCENT, boxShadow: `0 0 0 1px ${ACCENT}` }}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </Select>
              </FormControl>
              <FormControl>
                <FormLabel fontSize="xs" color={subtitleColor}>Desde</FormLabel>
                <Input type="date" value={since} onChange={(e) => { setSince(e.target.value); setMonth(""); }} borderRadius="10px" bg={inputBg} borderColor={borderColor} _focus={{ borderColor: ACCENT, boxShadow: `0 0 0 1px ${ACCENT}` }} />
              </FormControl>
              <FormControl>
                <FormLabel fontSize="xs" color={subtitleColor}>Hasta</FormLabel>
                <Input type="date" value={till} onChange={(e) => { setTill(e.target.value); setMonth(""); }} borderRadius="10px" bg={inputBg} borderColor={borderColor} _focus={{ borderColor: ACCENT, boxShadow: `0 0 0 1px ${ACCENT}` }} />
              </FormControl>
              <FormControl>
                <FormLabel fontSize="xs" color={subtitleColor}>O elige un mes</FormLabel>
                <Select
                  placeholder="Mes completo"
                  value={month}
                  onChange={(e) => handleMonthChange(e.target.value)}
                  borderRadius="10px"
                  bg={inputBg}
                  borderColor={borderColor}
                  _focus={{ borderColor: ACCENT, boxShadow: `0 0 0 1px ${ACCENT}` }}
                >
                  {MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
                </Select>
              </FormControl>
            </SimpleGrid>

            {!selectedBranch ? (
              <Text textAlign="center" color={subtitleColor} py={12}>
                Selecciona una sucursal y un rango de fechas para ver el cierre.
              </Text>
            ) : loading ? (
              <Flex justify="center" py={16}><Spinner color={ACCENT} /></Flex>
            ) : (
              <>
                {daysWithSales > 0 && !fullyReconciled && (
                  <HStack p={3} borderRadius="10px" bg="orange.50" border="1px solid" borderColor="orange.200" mb={6}>
                    <Icon as={AlertTriangle} color="orange.500" boxSize="16px" />
                    <Text fontSize="xs" color="orange.700">
                      {daysReconciled} de {daysWithSales} día(s) con Datafast ya están conciliados. Los días sin conciliar muestran el monto en bruto (sin descontar comisión) — ve a Cierre Diario de ese día para registrar el monto real.
                    </Text>
                  </HStack>
                )}
                {daysWithSales > 0 && fullyReconciled && (
                  <HStack p={3} borderRadius="10px" bg={sectionIconBg} mb={6}>
                    <Icon as={CheckCircle2} color={ACCENT} boxSize="16px" />
                    <Text fontSize="xs" color={subtitleColor}>Todos los días con Datafast en este rango ya están conciliados — los valores mostrados son los reales.</Text>
                  </HStack>
                )}

                <SimpleGrid columns={{ base: 2, md: totalRefunds > 0 ? 5 : 4 }} spacing={4} mb={6}>
                  <Box p={4} borderRadius="14px" bg={inputBg} border={`1px solid ${borderColor}`}>
                    <Text fontSize="xs" color={subtitleColor} textTransform="uppercase" mb={1}>Ventas realizadas</Text>
                    <Text fontWeight="800" fontSize="xl">{ventasCount}</Text>
                    <Text fontSize="10px" color={subtitleColor} mt={1}>{formatMoney(ventasTotalSinCobrar)} en total</Text>
                  </Box>
                  <Box p={4} borderRadius="14px" bg={inputBg} border={`1px solid ${borderColor}`}>
                    <Text fontSize="xs" color={subtitleColor} textTransform="uppercase" mb={1}>Dinero cobrado</Text>
                    <Text fontWeight="800" fontSize="xl" color={ACCENT}>{formatMoney(totalAbonos)}</Text>
                    <Text fontSize="10px" color={subtitleColor} mt={1}>al vender + retiros + abonos</Text>
                  </Box>
                  <Box p={4} borderRadius="14px" bg={inputBg} border={`1px solid ${borderColor}`}>
                    <Text fontSize="xs" color={subtitleColor} textTransform="uppercase" mb={1}>Egresos</Text>
                    <Text fontWeight="800" fontSize="xl" color="red.400">{formatMoney(totalEgresos)}</Text>
                  </Box>
                  {totalRefunds > 0 && (
                    <Box p={4} borderRadius="14px" bg={inputBg} border={`1px solid ${borderColor}`}>
                      <Text fontSize="xs" color={subtitleColor} textTransform="uppercase" mb={1}>Reembolsos</Text>
                      <Text fontWeight="800" fontSize="xl" color="red.400">{formatMoney(totalRefunds)}</Text>
                    </Box>
                  )}
                  <Box p={4} borderRadius="14px" bgGradient="linear(to-br, #00A88E, #00786A)" color="white">
                    <Text fontSize="xs" textTransform="uppercase" mb={1} opacity={0.9}>Balance real</Text>
                    <Text fontWeight="800" fontSize="xl">{formatMoney(balanceTotal)}</Text>
                  </Box>
                </SimpleGrid>

                <SectionTitle icon={DollarSign}>Por método de pago</SectionTitle>
                <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4} mb={8}>
                  <MethodCard method={METHODS[0]} abonosVal={abonosPorMetodo.efectivo} egresosVal={egresosPorMetodo.efectivo} refundsVal={refundsPorMetodo.efectivo} balance={balancePorMetodo.efectivo} />
                  <MethodCard method={METHODS[1]} abonosVal={abonosPorMetodo.transferencia} egresosVal={egresosPorMetodo.transferencia} refundsVal={refundsPorMetodo.transferencia} balance={balancePorMetodo.transferencia} />
                  <MethodCard method={METHODS[2]} abonosVal={abonosPorMetodo.datafast} egresosVal={egresosPorMetodo.datafast} refundsVal={refundsPorMetodo.datafast} balance={balancePorMetodo.datafast} isDatafast />
                </SimpleGrid>

                {/* Desglose de ventas del rango */}
                {sales.filter((s) => !s.is_refund).length > 0 && (
                  <>
                    <SectionTitle icon={DollarSign}>Ventas del período</SectionTitle>
                    <Box overflowX="auto" borderRadius="14px" border={`1px solid ${borderColor}`} mb={8}>
                      <Table variant="simple" size="sm">
                        <Thead>
                          <Tr>
                            <Th color={subtitleColor}>Fecha</Th>
                            <Th color={subtitleColor}>Paciente</Th>
                            <Th color={subtitleColor} textAlign="right">Total venta</Th>
                            <Th color={subtitleColor}>Método</Th>
                            <Th color={subtitleColor} textAlign="right">Abono al vender</Th>
                          </Tr>
                        </Thead>
                        <Tbody>
                          {sales.filter((s) => !s.is_refund).map((s) => {
                            const initialPayment = (abonosPorVenta[s.id] || [])[0];
                            return (
                              <Tr key={s.id}>
                                <Td>{new Date(`${s.date}T00:00:00`).toLocaleDateString("es-EC", { day: "2-digit", month: "short" })}</Td>
                                <Td>{s.patients?.pt_firstname} {s.patients?.pt_lastname}</Td>
                                <Td textAlign="right" color={subtitleColor}>{formatMoney(s.total)}</Td>
                                <Td>
                                  {initialPayment ? (
                                    <Badge colorScheme={initialPayment.payment_method === "efectivo" ? "teal" : initialPayment.payment_method === "transferencia" ? "blue" : "purple"} borderRadius="full" px={2} textTransform="capitalize">
                                      {initialPayment.payment_method}
                                    </Badge>
                                  ) : (
                                    <Text fontSize="xs" color={subtitleColor}>—</Text>
                                  )}
                                </Td>
                                <Td textAlign="right" fontWeight="semibold" color={ACCENT}>
                                  {initialPayment ? formatMoney(initialPayment.amount) : formatMoney(0)}
                                </Td>
                              </Tr>
                            );
                          })}
                        </Tbody>
                      </Table>
                      <Text fontSize="10px" color={subtitleColor} p={2}>
                        "Abono al vender" es solo lo que se dio en el momento de la venta. Cualquier pago posterior (retiro, abono aparte) se ve únicamente en "Abonos del período" de abajo, para no repetir el mismo dinero dos veces.
                      </Text>
                    </Box>
                  </>
                )}

                {/* Desglose de abonos del rango — solo los posteriores a
                    la venta (el abono inicial ya se ve arriba, en Ventas). */}
                {abonos.filter((a) => !initialAbonoIds.has(a.id)).length > 0 && (
                  <>
                    <SectionTitle icon={Banknote}>Abonos del período</SectionTitle>
                    <Box overflowX="auto" borderRadius="14px" border={`1px solid ${borderColor}`} mb={8}>
                      <Table variant="simple" size="sm">
                        <Thead>
                          <Tr>
                            <Th color={subtitleColor}>Fecha</Th>
                            <Th color={subtitleColor}>Paciente</Th>
                            <Th color={subtitleColor}>Método</Th>
                            <Th color={subtitleColor} textAlign="right">Monto</Th>
                          </Tr>
                        </Thead>
                        <Tbody>
                          {abonos.filter((a) => !initialAbonoIds.has(a.id)).map((a) => (
                            <Tr key={a.id}>
                              <Td>{new Date(a.paid_at).toLocaleDateString("es-EC", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</Td>
                              <Td>{a.sales?.patients?.pt_firstname} {a.sales?.patients?.pt_lastname}</Td>
                              <Td>
                                <Badge colorScheme={a.payment_method === "efectivo" ? "teal" : a.payment_method === "transferencia" ? "blue" : "purple"} borderRadius="full" px={2} textTransform="capitalize">
                                  {a.payment_method}
                                </Badge>
                              </Td>
                              <Td textAlign="right" fontWeight="semibold" color={ACCENT}>{formatMoney(a.amount)}</Td>
                            </Tr>
                          ))}
                        </Tbody>
                      </Table>
                      <Text fontSize="10px" color={subtitleColor} p={2}>
                        El total de "Dinero cobrado" arriba sí suma todo — el abono inicial de cada venta, más estos pagos posteriores.
                      </Text>
                    </Box>
                  </>
                )}

                {/* Desglose de reembolsos del rango */}
                {refunds.length > 0 && (
                  <>
                    <SectionTitle icon={TrendingDown}>Reembolsos del período</SectionTitle>
                    <Box overflowX="auto" borderRadius="14px" border={`1px solid ${borderColor}`} mb={8}>
                      <Table variant="simple" size="sm">
                        <Thead>
                          <Tr>
                            <Th color={subtitleColor}>Fecha</Th>
                            <Th color={subtitleColor}>Paciente</Th>
                            <Th color={subtitleColor}>Método</Th>
                            <Th color={subtitleColor} textAlign="right">Monto</Th>
                          </Tr>
                        </Thead>
                        <Tbody>
                          {refunds.map((r) => (
                            <Tr key={r.id}>
                              <Td>{new Date(r.refund_date).toLocaleDateString("es-EC", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</Td>
                              <Td>{r.sales?.patients?.pt_firstname} {r.sales?.patients?.pt_lastname}</Td>
                              <Td>
                                <Badge colorScheme={r.payment_method === "efectivo" ? "teal" : r.payment_method === "transferencia" ? "blue" : "purple"} borderRadius="full" px={2} textTransform="capitalize">
                                  {r.payment_method}
                                </Badge>
                              </Td>
                              <Td textAlign="right" fontWeight="semibold" color="red.400">-{formatMoney(r.refund_amount)}</Td>
                            </Tr>
                          ))}
                        </Tbody>
                      </Table>
                    </Box>
                  </>
                )}

                {/* Desglose de egresos del rango */}
                {egresos.length > 0 && (
                  <>
                    <SectionTitle icon={TrendingDown}>Egresos del período</SectionTitle>
                    <Box overflowX="auto" borderRadius="14px" border={`1px solid ${borderColor}`}>
                      <Table variant="simple" size="sm">
                        <Thead>
                          <Tr>
                            <Th color={subtitleColor}>Fecha</Th>
                            <Th color={subtitleColor}>Especificación</Th>
                            <Th color={subtitleColor}>Método</Th>
                            <Th color={subtitleColor} textAlign="right">Valor</Th>
                          </Tr>
                        </Thead>
                        <Tbody>
                          {egresos.map((e) => (
                            <Tr key={e.id}>
                              <Td>{new Date(`${e.date}T00:00:00`).toLocaleDateString("es-EC", { day: "2-digit", month: "short" })}</Td>
                              <Td>{e.specification || "—"}</Td>
                              <Td>
                                <Badge colorScheme={e.payment_in === "efectivo" ? "teal" : e.payment_in === "transferencia" ? "blue" : "purple"} borderRadius="full" px={2} textTransform="capitalize">
                                  {e.payment_in}
                                </Badge>
                              </Td>
                              <Td textAlign="right" fontWeight="semibold" color="red.400">-{formatMoney(e.value)}</Td>
                            </Tr>
                          ))}
                        </Tbody>
                      </Table>
                    </Box>
                  </>
                )}
              </>
            )}
          </Box>
        </Box>
      </Container>
    </Box>
  );
};

export default CashClousure;
