import { useRef, useEffect, useState, useCallback } from 'react';
import { Box, Flex, Text, Button } from '@chakra-ui/react';
import SignaturePad from 'signature_pad';
import { Eraser, Scissors, Check } from 'lucide-react';

const ACCENT = '#00A88E';
const INK = '#16231F';
const PEN = '#0F1F4D'; // tinta azul-negra, como un esfero
const AMBER = '#F2C94C';
const FONT_HEAD = "'Bricolage Grotesque', 'Segoe UI', system-ui, sans-serif";
const FONT_NUM = "'DM Mono', ui-monospace, Menlo, monospace";
const HAND = "'Caveat', 'Segoe Script', cursive";

/**
 * Talón de firma: una tira de papel con perforado, una "X" y una línea,
 * como en un contrato impreso. La firma se dibuja sobre el papel y se exporta
 * siempre sobre fondo blanco (el certificado se imprime en blanco).
 *
 * Props:
 *  - onSave(dataUrl | null): se llama al terminar cada trazo y al borrar.
 *  - value: firma ya guardada (por ejemplo un borrador); se muestra si el talón está vacío.
 *  - name / idNumber: se imprimen bajo la línea (nombre del paciente).
 */
const SignatureSlip = ({ onSave, value, name, idNumber, compact = false }) => {
  const canvasRef = useRef(null);
  const padRef = useRef(null);
  const onSaveRef = useRef(onSave);
  const [signed, setSigned] = useState(false);

  useEffect(() => { onSaveRef.current = onSave; }, [onSave]);

  // Exporta sobre blanco para que el PDF/certificado nunca quede con fondo transparente o negro.
  const exportPng = useCallback(() => {
    const src = canvasRef.current;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    return out.toDataURL('image/png');
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const pad = new SignaturePad(canvas, {
      backgroundColor: 'rgba(0,0,0,0)',
      penColor: PEN,
      minWidth: 1.4,
      maxWidth: 3.4,
      velocityFilterWeight: 0.7,
    });
    padRef.current = pad;

    const fit = () => {
      const data = pad.toData();
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = canvas.offsetHeight * ratio;
      canvas.getContext('2d').scale(ratio, ratio);
      pad.clear();
      if (data && data.length) pad.fromData(data);
    };
    fit();
    window.addEventListener('resize', fit);

    pad.addEventListener('endStroke', () => {
      const has = !pad.isEmpty();
      setSigned(has);
      onSaveRef.current(has ? exportPng() : null);
    });

    return () => {
      window.removeEventListener('resize', fit);
      pad.off();
    };
  }, [exportPng]);

  const clear = () => {
    padRef.current?.clear();
    setSigned(false);
    onSave(null);
  };

  const showSaved = !signed && !!value;
  const isSigned = signed || showSaved;
  const today = new Date().toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric' });

  return (
    <Box>
      {/* Perforado */}
      <Flex align="center" gap={2} color="rgba(22,35,31,0.4)" mb="-1px" aria-hidden="true">
        <Scissors size={16} />
        <Box flex="1" borderTop="2px dashed rgba(22,35,31,0.3)" />
        <Text fontFamily={HAND} fontSize="18px" lineHeight="1">talón de firma</Text>
      </Flex>

      <Box
        position="relative" h={compact ? '200px' : { base: '190px', md: '220px' }} bg="#FFFFFF" borderRadius="0 0 8px 8px"
        boxShadow="0 10px 24px -14px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(22,35,31,0.08)"
      >
        {/* Banderita "Firme aquí" */}
        <Flex
          position="absolute" left="-6px" bottom={compact ? '96px' : { base: '92px', md: '104px' }} h="34px" pl={3} pr={6} align="center" zIndex={1}
          bg={AMBER} color={INK} fontFamily={HAND} fontWeight={700} fontSize="22px" lineHeight="1" pointerEvents="none"
          style={{ clipPath: 'polygon(0 0, 88% 0, 100% 50%, 88% 100%, 0 100%)', boxShadow: '0 2px 0 rgba(0,0,0,0.12)' }}
          opacity={isSigned ? 0 : 1} transform={isSigned ? 'translateX(-30px)' : 'none'} transition="opacity .25s, transform .25s"
          aria-hidden="true"
        >
          Firme aquí
        </Flex>

        {/* La X y la línea de firma */}
        <Text aria-hidden="true" position="absolute" left="30px" bottom={compact ? '52px' : { base: '52px', md: '62px' }} fontFamily={FONT_HEAD} fontWeight={800} fontSize="34px" lineHeight="1" color="rgba(22,35,31,0.55)">X</Text>
        <Box aria-hidden="true" position="absolute" left="62px" right="28px" bottom={compact ? '56px' : { base: '56px', md: '66px' }} borderBottom="2px solid" borderColor="rgba(22,35,31,0.75)" />

        {/* Nombre impreso y fecha bajo la línea */}
        <Flex position="absolute" left="62px" right="28px" bottom={compact ? '20px' : { base: '22px', md: '28px' }} justify="space-between" gap={3} fontFamily={FONT_NUM} fontSize="12px" color="#5B6763">
          <Text noOfLines={1}>{name ? `${name}${idNumber ? ` · ${idNumber}` : ''}` : 'Nombre del paciente'}</Text>
          <Text flexShrink={0}>{today}</Text>
        </Flex>

        {/* Firma guardada (borrador) mientras el talón está vacío */}
        {showSaved && (
          <Box as="img" src={value} alt="Firma guardada" position="absolute" inset={0} w="100%" h="100%" objectFit="contain" pointerEvents="none" style={{ mixBlendMode: 'multiply' }} />
        )}

        <canvas
          ref={canvasRef} aria-label="Zona de firma" tabIndex={0}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: 'crosshair', outline: 'none' }}
        />

        {/* Sello de firmado */}
        <Flex
          position="absolute" right={{ base: '14px', md: '26px' }} top={{ base: '12px', md: '16px' }} boxSize={compact ? '62px' : '76px'} borderRadius="full"
          border="3px solid" borderColor={ACCENT} color={ACCENT} direction="column" align="center" justify="center" lineHeight="1" pointerEvents="none"
          transform={isSigned ? 'rotate(-12deg) scale(1)' : 'rotate(-12deg) scale(1.6)'} opacity={isSigned ? 0.9 : 0}
          transition="opacity .25s, transform .3s cubic-bezier(.3,1.4,.5,1)"
          aria-hidden="true"
        >
          <Check size={18} strokeWidth={3} />
          <Text fontFamily={FONT_HEAD} fontWeight={800} fontSize="10px" letterSpacing="0.04em" mt="2px">FIRMADO</Text>
        </Flex>

        {isSigned && (
          <Button
            type="button" size="sm" variant="ghost" leftIcon={<Eraser size={15} />} position="absolute" left="14px" top="10px"
            color="#5B6763" onClick={clear} _hover={{ bg: 'rgba(22,35,31,0.07)' }}
          >
            Borrar y firmar de nuevo
          </Button>
        )}
      </Box>

      <Text mt={2} fontSize="12px" color="#5B6763" display={compact ? 'none' : 'block'}>La firma se guarda sola al terminar cada trazo. Se imprime en tinta sobre fondo blanco.</Text>
    </Box>
  );
};

export default SignatureSlip;
