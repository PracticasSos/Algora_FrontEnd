import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box, Flex, HStack, Input, Select, Button, Badge, Text, Skeleton,
  Table, Thead, Tbody, Tr, Th, Td, useColorModeValue,
} from "@chakra-ui/react";
import { supabase } from "../../../api/supabase";
import { money, fmtDate } from "./ConsignmentModals";
import SaleConsignmentModal from "./SaleConsignmentModal";

const dayStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Lista de ventas (retiradas o no) para marcar cuáles pertenecen a una conciliación. */
const SalesAssign = ({ onChanged }) => {
  const muted = useColorModeValue("gray.500", "gray.400");
  const rowHover = useColorModeValue("gray.50", "whiteAlpha.100");
  const [from, setFrom] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 30); return dayStr(d); });
  const [to, setTo] = useState(() => dayStr(new Date()));
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [sales, setSales] = useState([]);
  const [lines, setLines] = useState({});
  const [active, setActive] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("sales")
      .select("id, date, total, inventario_id, is_completed, is_refund, stock_deducted, pickup_completed_at, patients(pt_firstname, pt_lastname), inventario:inventario_id(brand), branchs:branchs_id(name)")
      .gte("date", from).lte("date", to)
      .order("date", { ascending: false }).order("id", { ascending: false })
      .limit(500);
    const list = (data || []).filter((s) => !s.is_refund);
    setSales(list);
    if (list.length) {
      const { data: ln } = await supabase.from("consignment_lines").select("sale_id, status, brand, unit_cost").in("sale_id", list.map((s) => s.id));
      setLines(Object.fromEntries((ln || []).map((l) => [l.sale_id, l])));
    } else setLines({});
    setLoading(false);
  }, [from, to]);

  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (status === "done" && !s.is_completed) return false;
      if (status === "pending" && s.is_completed) return false;
      if (!q) return true;
      const name = `${s.patients?.pt_firstname || ""} ${s.patients?.pt_lastname || ""}`.toLowerCase();
      return name.includes(q) || (s.inventario?.brand || "").toLowerCase().includes(q) || String(s.id) === q;
    });
  }, [sales, status, search]);

  useEffect(() => { setPage(1); }, [from, to, status, search, pageSize]);
  const totalPages = Math.max(1, Math.ceil(shown.length / pageSize));
  const current = Math.min(page, totalPages);
  const pageRows = shown.slice((current - 1) * pageSize, current * pageSize);

  const badge = (l) => {
    if (!l) return <Text fontSize="xs" color={muted}>—</Text>;
    if (l.status === "excluded") return <Badge borderRadius="full">Nuestra</Badge>;
    if (l.status === "paid") return <Badge colorScheme="green" borderRadius="full">Pagada · {l.brand}</Badge>;
    return <Badge colorScheme="orange" borderRadius="full">Conciliación · {l.brand}</Badge>;
  };

  return (
    <Box p={4}>
      <Flex gap={3} wrap="wrap" mb={4} align="end">
        <Box><Text fontSize="xs" color={muted}>Desde</Text><Input type="date" size="sm" borderRadius="10px" value={from} onChange={(e) => setFrom(e.target.value)} /></Box>
        <Box><Text fontSize="xs" color={muted}>Hasta</Text><Input type="date" size="sm" borderRadius="10px" value={to} onChange={(e) => setTo(e.target.value)} /></Box>
        <Box><Text fontSize="xs" color={muted}>Retiro</Text>
          <Select size="sm" borderRadius="10px" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">Todas</option><option value="done">Ya retiradas</option><option value="pending">Por retirar</option>
          </Select>
        </Box>
        <Box flex="1" minW="180px"><Text fontSize="xs" color={muted}>Buscar</Text><Input size="sm" borderRadius="10px" placeholder="Paciente, armazón o # de venta" value={search} onChange={(e) => setSearch(e.target.value)} /></Box>
      </Flex>
      <Box overflowX="auto">
        {loading ? <Skeleton h="160px" /> : (
          <Table size="sm">
            <Thead><Tr><Th>Fecha</Th><Th>Venta</Th><Th>Paciente</Th><Th>Armazón</Th><Th>Retiro</Th><Th>Conciliación</Th><Th></Th></Tr></Thead>
            <Tbody>
              {shown.length === 0 ? <Tr><Td colSpan={7} textAlign="center" py={8} color={muted}>No hay ventas en este rango.</Td></Tr> : pageRows.map((s) => (
                <Tr key={s.id} _hover={{ bg: rowHover }}>
                  <Td>{fmtDate(`${s.date}T12:00:00`)}</Td>
                  <Td>#{s.id}</Td>
                  <Td>{`${s.patients?.pt_firstname || ""} ${s.patients?.pt_lastname || ""}`.trim() || "—"}</Td>
                  <Td>{s.inventario?.brand || "—"}</Td>
                  <Td>{s.is_completed ? <Badge colorScheme="teal" borderRadius="full">Retirada</Badge> : <Badge colorScheme="gray" borderRadius="full">Pendiente</Badge>}</Td>
                  <Td>{badge(lines[s.id])}</Td>
                  <Td isNumeric><Button size="xs" variant="outline" borderRadius="full" isDisabled={lines[s.id]?.status === "paid"} onClick={() => setActive(s)}>Asignar</Button></Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Box>
      {!loading && shown.length > 0 && (
        <Flex justify="space-between" align="center" mt={4} wrap="wrap" gap={3}>
          <HStack spacing={2}>
            <Text fontSize="xs" color={muted}>{(current - 1) * pageSize + 1}–{Math.min(current * pageSize, shown.length)} de {shown.length}</Text>
            <Select size="xs" w="80px" borderRadius="8px" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
              <option value={15}>15</option><option value={30}>30</option><option value={50}>50</option>
            </Select>
          </HStack>
          <HStack spacing={2}>
            <Button size="xs" variant="outline" borderRadius="full" onClick={() => setPage(1)} isDisabled={current === 1}>«</Button>
            <Button size="xs" variant="outline" borderRadius="full" onClick={() => setPage(current - 1)} isDisabled={current === 1}>Anterior</Button>
            <Text fontSize="xs">Página {current} de {totalPages}</Text>
            <Button size="xs" variant="outline" borderRadius="full" onClick={() => setPage(current + 1)} isDisabled={current === totalPages}>Siguiente</Button>
            <Button size="xs" variant="outline" borderRadius="full" onClick={() => setPage(totalPages)} isDisabled={current === totalPages}>»</Button>
          </HStack>
        </Flex>
      )}
      <SaleConsignmentModal
        isOpen={!!active}
        onClose={() => setActive(null)}
        sale={active ? { ...active, frameName: active.inventario?.brand, branchName: active.branchs?.name } : null}
        onSaved={() => { load(); onChanged?.(); }}
      />
    </Box>
  );
};

export default SalesAssign;
