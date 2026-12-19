import { useEffect, useMemo, useState } from "react";
import {
  Modal, ModalOverlay, ModalContent, ModalHeader, ModalCloseButton, ModalBody, ModalFooter,
  Button, Select, RadioGroup, Radio, Checkbox, FormControl, FormLabel, VStack, Box, Text, Badge, Spinner, Flex,
  useToast, useColorModeValue,
} from "@chakra-ui/react";
import { supabase } from "../../../api/supabase";
import { useAuth } from "../../AuthContext";
import { ACCENT, money, logInventory, userLabel } from "./ConsignmentModals";

/**
 * Se abre desde Retiros: permite decir si ESTA venta pertenece a una consignación,
 * de qué proveedor y cuál de los armazones consignados (p. ej. con clip / sin clip).
 */
const SaleConsignmentModal = ({ isOpen, onClose, sale, onSaved }) => {
  const { user } = useAuth();
  const toast = useToast();
  const bg = useColorModeValue("gray.50", "gray.700");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [suppliers, setSuppliers] = useState([]);
  const [items, setItems] = useState([]);
  const [original, setOriginal] = useState(null);
  const [existing, setExisting] = useState(null);
  const [belongs, setBelongs] = useState("yes");
  const [supplierId, setSupplierId] = useState("");
  const [itemId, setItemId] = useState("");
  const [adjust, setAdjust] = useState(true);

  useEffect(() => {
    if (!isOpen || !sale) return;
    (async () => {
      setLoading(true);
      const [{ data: sup }, { data: inv }, { data: line }, orig] = await Promise.all([
        supabase.from("suppliers").select("*").eq("active", true).order("name"),
        supabase.from("inventario").select("*").not("supplier_id", "is", null).order("brand"),
        supabase.from("consignment_lines").select("*").eq("sale_id", sale.id).maybeSingle(),
        sale.inventario_id ? supabase.from("inventario").select("*").eq("id", sale.inventario_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      setSuppliers(sup || []);
      setItems(inv || []);
      setExisting(line || null);
      setOriginal(orig?.data || null);
      if (line && line.status !== "excluded") {
        setBelongs("yes"); setSupplierId(String(line.supplier_id)); setItemId(String(line.inventario_id));
      } else if (line?.status === "excluded") {
        setBelongs("no"); setSupplierId(""); setItemId("");
      } else {
        const origConsigned = orig?.data?.supplier_id;
        setBelongs("yes");
        setSupplierId(origConsigned ? String(origConsigned) : (sup && sup.length === 1 ? String(sup[0].id) : ""));
        setItemId(origConsigned ? String(orig.data.id) : "");
      }
      setAdjust(true);
      setLoading(false);
    })();
  }, [isOpen, sale]);

  const supplierItems = useMemo(() => items.filter((i) => String(i.supplier_id) === String(supplierId)), [items, supplierId]);
  const chosen = items.find((i) => String(i.id) === String(itemId));
  const isPaid = existing?.status === "paid";
  const alreadyCounted = existing && existing.status !== "excluded";
  // Solo hay algo que corregir si el stock de esta venta ya se descontó (retirada o ventas antiguas)
  const willAdjust = belongs === "yes" && !alreadyCounted && sale?.stock_deducted !== false && chosen && original && original.id !== chosen.id;
  const pickedDate = sale?.pickup_completed_at || sale?.date || new Date().toISOString();

  const save = async () => {
    if (isPaid) return toast({ title: "Esta venta ya se pagó al proveedor", description: "No se puede cambiar.", status: "warning", duration: 4000 });
    setSaving(true);
    try {
      if (belongs === "yes") {
        if (!chosen) throw new Error("Elige el proveedor y el armazón");
        if (chosen.cost_price == null) throw new Error("Ese armazón no tiene costo definido. Ponlo en Consignaciones → Stock.");
        const { error } = await supabase.from("consignment_lines").upsert([{
          supplier_id: chosen.supplier_id, inventario_id: chosen.id, sale_id: sale.id, brand: chosen.brand,
          unit_cost: Number(chosen.cost_price), picked_up_at: pickedDate, status: "pending", manual: true,
        }], { onConflict: "sale_id" });
        if (error) throw error;
        if (adjust && willAdjust) {
          // el armazón "nuestro" con el que se vendió recupera 1 y el consignado baja 1
          const aNew = { ...original, quantity: (Number(original.quantity) || 0) + 1 };
          const cNew = { ...chosen, quantity: Math.max(0, (Number(chosen.quantity) || 0) - 1) };
          await supabase.from("inventario").update({ quantity: aNew.quantity }).eq("id", original.id);
          await supabase.from("inventario").update({ quantity: cNew.quantity }).eq("id", chosen.id);
          await logInventory(user, "editado", original, aNew, original.brand, sale.branchName);
          await logInventory(user, "editado", chosen, cNew, chosen.brand, sale.branchName);
        }
        toast({ title: "Venta asignada a conciliación", description: `${chosen.brand} · ${money(chosen.cost_price)}`, status: "success", duration: 3500 });
      } else {
        if (existing?.manual) {
          const { error } = await supabase.from("consignment_lines").delete().eq("id", existing.id);
          if (error) throw error;
        } else if (existing) {
          const { error } = await supabase.from("consignment_lines").update({ status: "excluded" }).eq("id", existing.id);
          if (error) throw error;
        } else if (original?.supplier_id) {
          const { error } = await supabase.from("consignment_lines").insert([{
            supplier_id: original.supplier_id, inventario_id: original.id, sale_id: sale.id, brand: original.brand,
            unit_cost: 0, picked_up_at: pickedDate, status: "excluded",
          }]);
          if (error) throw error;
        }
        toast({ title: "Marcada como venta nuestra", description: "No se le debe nada al proveedor por esta venta.", status: "success", duration: 3500 });
      }
      onSaved?.();
      onClose();
    } catch (err) {
      toast({ title: "No se pudo guardar", description: err.message, status: "error", duration: 5000, isClosable: true });
    } finally { setSaving(false); }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} isCentered size="md">
      <ModalOverlay backdropFilter="blur(2px)" />
      <ModalContent borderRadius="20px" overflow="hidden">
        <Box h="4px" bg={ACCENT} />
        <ModalHeader fontSize="md">Conciliación · Venta #{sale?.id}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          {loading ? <Flex justify="center" py={8}><Spinner color={ACCENT} /></Flex> : (
            <VStack align="stretch" spacing={4}>
              {existing && (
                <Box p={3} bg={bg} borderRadius="12px">
                  <Text fontSize="xs" color="gray.500">Estado actual</Text>
                  <Text fontSize="sm" fontWeight="semibold">
                    {existing.status === "excluded" ? "Marcada como venta nuestra" : `${existing.brand} · ${money(existing.unit_cost)} `}
                    {existing.status === "paid" && <Badge ml={2} colorScheme="green">Ya pagada</Badge>}
                    {existing.status === "pending" && <Badge ml={2} colorScheme="orange">Por pagar</Badge>}
                  </Text>
                </Box>
              )}
              <FormControl>
                <FormLabel fontSize="sm">¿Este armazón pertenece a una conciliación?</FormLabel>
                <RadioGroup value={belongs} onChange={setBelongs}>
                  <VStack align="start" spacing={2}>
                    <Radio value="yes" colorScheme="teal" isDisabled={isPaid}>Sí, es de un proveedor en conciliación</Radio>
                    <Radio value="no" colorScheme="teal" isDisabled={isPaid}>No, es nuestro</Radio>
                  </VStack>
                </RadioGroup>
              </FormControl>

              {belongs === "yes" && (
                <>
                  <FormControl isDisabled={isPaid}>
                    <FormLabel fontSize="xs">Proveedor</FormLabel>
                    <Select placeholder="Selecciona" value={supplierId} onChange={(e) => { setSupplierId(e.target.value); setItemId(""); }} bg={bg} borderRadius="10px">
                      {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </Select>
                  </FormControl>
                  <FormControl isDisabled={isPaid || !supplierId}>
                    <FormLabel fontSize="xs">¿Cuál armazón? (modelo y costo)</FormLabel>
                    <Select placeholder="Selecciona" value={itemId} onChange={(e) => setItemId(e.target.value)} bg={bg} borderRadius="10px">
                      {supplierItems.map((i) => <option key={i.id} value={i.id}>{i.brand} · costo {i.cost_price == null ? "—" : money(i.cost_price)} · stock {i.quantity}</option>)}
                    </Select>
                  </FormControl>
                  {sale?.frameName && <Text fontSize="xs" color="gray.500">La venta se registró con: <b>{sale.frameName}</b></Text>}
                  {willAdjust && (
                    <Checkbox isChecked={adjust} onChange={(e) => setAdjust(e.target.checked)} colorScheme="teal" alignItems="flex-start">
                      <Text fontSize="xs">Ajustar inventario: devolver 1 a “{original.brand}” y descontar 1 de “{chosen.brand}”</Text>
                    </Checkbox>
                  )}
                  <Text fontSize="xs" color="gray.500">Se le debe al proveedor el costo del armazón elegido cuando el cliente retira (si ya retiró, pasa directo a Por pagar).</Text>
                </>
              )}
              {belongs === "no" && <Text fontSize="xs" color="gray.500">Esta venta no se le cobrará al proveedor ni aparecerá en Por pagar.</Text>}
            </VStack>
          )}
        </ModalBody>
        <ModalFooter gap={2}>
          <Button variant="ghost" size="sm" onClick={onClose}>Cancelar</Button>
          <Button size="sm" bg={ACCENT} color="white" _hover={{ bg: "#00967f" }} borderRadius="10px" onClick={save} isLoading={saving} isDisabled={loading || isPaid}>Guardar</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default SaleConsignmentModal;
