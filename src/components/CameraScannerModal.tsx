import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { CameraOff, Flashlight, FlashlightOff, RefreshCw, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import './ui/ui.css';

interface CameraScannerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onScan: (code: string) => void;
}

interface CameraDevice {
    id: string;
    label: string;
}

// Selects the highest quality 1x Wide camera, avoiding blurry ultra-wide (0.5x) and telephoto lenses.
const getBestBackCamera = (devices: CameraDevice[]): string | null => {
    if (!devices || devices.length === 0) return null;

    // Filter for back cameras
    const backCameras = devices.filter(device => {
        const label = device.label.toLowerCase();
        return label.includes('back') || 
               label.includes('traseira') || 
               label.includes('rear') || 
               label.includes('environment');
    });

    if (backCameras.length === 0) return null;

    // Prioritize the main Wide camera. Avoid ultra-wide (0.5x), telephoto (3x/5x), and virtual dual/triple cameras.
    const mainBackCamera = backCameras.find(device => {
        const label = device.label.toLowerCase();
        return !label.includes('ultra') && 
               !label.includes('tele') && 
               !label.includes('0.5x') && 
               !label.includes('zoom') &&
               !label.includes('dupla') &&
               !label.includes('tripla') &&
               !label.includes('dual') &&
               !label.includes('triple');
    });

    // Fall back to first back camera if specific main camera is not identified
    return mainBackCamera ? mainBackCamera.id : backCameras[0].id;
};

export const CameraScannerModal: React.FC<CameraScannerModalProps> = ({
    isOpen,
    onClose,
    onScan
}) => {
    const [cameras, setCameras] = useState<CameraDevice[]>([]);
    const [activeCameraId, setActiveCameraId] = useState<string>('');
    const [runningResolution, setRunningResolution] = useState<string>('');
    const [currentFacingMode, setCurrentFacingMode] = useState<'environment' | 'user'>('environment');
    
    const [isScanning, setIsScanning] = useState(false);
    const [hasPermission, setHasPermission] = useState<boolean | null>(null);
    const [isScannedSuccess, setIsScannedSuccess] = useState(false);
    
    const [isTorchOn, setIsTorchOn] = useState(false);
    const [torchSupported, setTorchSupported] = useState(false);
    
    const scannerRef = useRef<Html5Qrcode | null>(null);
    const hasScannedRef = useRef(false);
    const startingRef = useRef(false);
    const containerId = 'camera-scanner-element';

    useEffect(() => {
        if (!isOpen) return;

        hasScannedRef.current = false;
        startingRef.current = false;

        // Initialize scanner instance with format filters in the constructor configuration
        const html5Qrcode = new Html5Qrcode(containerId, {
            formatsToSupport: [
                Html5QrcodeSupportedFormats.CODE_128,
                Html5QrcodeSupportedFormats.CODE_39,
                Html5QrcodeSupportedFormats.EAN_13
            ],
            verbose: false
        });
        scannerRef.current = html5Qrcode;

        const startScanning = async () => {
            if (startingRef.current) return;
            startingRef.current = true;

            try {
                // Request camera permission and list devices immediately (preserving user gesture context)
                const devices = await Html5Qrcode.getCameras();
                setHasPermission(true);
                setCameras(devices);

                if (devices && devices.length > 0) {
                    const bestCameraId = getBestBackCamera(devices);
                    if (bestCameraId) {
                        setActiveCameraId(bestCameraId);
                        await startScannerOnDevice(html5Qrcode, bestCameraId);
                        return;
                    }
                }
                
                // Fallback if no specific camera was listed
                await startScannerOnDevice(html5Qrcode, { facingMode: "environment" });
            } catch (err) {
                console.warn('Erro ao solicitar/listar cameras, tentando facingMode como fallback:', err);
                try {
                    await startScannerOnDevice(html5Qrcode, { facingMode: "environment" });
                } catch {
                    setHasPermission(false);
                }
            }
        };

        startScanning();

        return () => {
            hasScannedRef.current = true;
            startingRef.current = false;
            
            if (scannerRef.current) {
                const scanner = scannerRef.current;
                if (scanner.isScanning) {
                    scanner.stop().catch(err => console.error('Erro ao parar scanner no unmount', err));
                }
            }
            scannerRef.current = null;
        };
    }, [isOpen]);

    const startScannerOnDevice = async (
        scanner: Html5Qrcode, 
        cameraSelector: string | { facingMode: "environment" | "user" }
    ) => {
        try {
            if (scanner.isScanning) {
                await scanner.stop();
            }
            setIsScanning(true);
            setIsTorchOn(false);
            setTorchSupported(false);
            setRunningResolution('');
            setIsScannedSuccess(false);

            // Request HD video resolution constraints using a flexible range.
            const videoConstraints: MediaTrackConstraints = {
                width: { min: 640, ideal: 1280, max: 1920 },
                height: { min: 480, ideal: 720, max: 1080 },
                facingMode: typeof cameraSelector === 'string' ? undefined : cameraSelector.facingMode
            };

            if (typeof cameraSelector === 'string') {
                videoConstraints.deviceId = { exact: cameraSelector };
            }

            await scanner.start(
                cameraSelector,
                {
                    fps: 12, // 12 FPS: balanced decoding frequency without CPU throttling
                    qrbox: (width, height) => {
                        // A generous scanning box (450x180) to allow scan area flexibility without CPU lag
                        const boxWidth = Math.min(width * 0.85, 450);
                        const boxHeight = Math.min(height * 0.45, 180);
                        return { width: boxWidth, height: boxHeight };
                    },
                    videoConstraints
                    // Omitted "experimentalFeatures" to bypass Apple's buggy native BarcodeDetector API on iOS 18
                },
                (decodedText) => {
                    if (hasScannedRef.current) return;
                    if (decodedText) {
                        hasScannedRef.current = true;
                        
                        // Trigger visual success feedback
                        setIsScannedSuccess(true);
                        
                        // Vibrate if supported (satisfying physical feedback)
                        if (typeof navigator !== 'undefined' && navigator.vibrate) {
                            try {
                                navigator.vibrate(100);
                            } catch (e) {}
                        }

                        // Stop scanner immediately
                        const currentScanner = scannerRef.current;
                        if (currentScanner && currentScanner.isScanning) {
                            currentScanner.stop().catch(() => {});
                        }
                        setIsScanning(false);
                        
                        // Delay closure for 300ms to display visual success animation
                        setTimeout(() => {
                            onScan(decodedText);
                            onClose();
                        }, 300);
                    }
                },
                () => {
                    // Suppress verbose frame scanning errors
                }
            );

            setHasPermission(true);

            // Read settings from the active video track to know which camera and resolution are running
            try {
                const settings = (scanner as any).getRunningTrackSettings?.();
                if (settings) {
                    if (settings.deviceId) {
                        setActiveCameraId(settings.deviceId);
                    }
                    if (settings.width && settings.height) {
                        setRunningResolution(`${settings.width}x${settings.height}`);
                    }
                }
            } catch (e) {
                console.warn("Não foi possível ler as configurações da câmera ativa:", e);
            }

            // Check if torch/flashlight is supported on the active video track
            try {
                const capabilities = (scanner as any).getRunningTrackCapabilities?.();
                if (capabilities && capabilities.torch) {
                    setTorchSupported(true);
                }
            } catch (e) {
                console.warn("Não foi possível verificar suporte a lanterna:", e);
            }
        } catch (err) {
            console.error('Erro ao iniciar scanner no dispositivo', err);
            
            // Fallback chain
            if (typeof cameraSelector === 'string') {
                console.log('Tentando fallback para facingMode environment...');
                setActiveCameraId('');
                await startScannerOnDevice(scanner, { facingMode: 'environment' });
            } else if (typeof cameraSelector !== 'string' && cameraSelector.facingMode === 'environment') {
                console.log('Camera traseira indisponível. Tentando camera frontal como fallback...');
                setCurrentFacingMode('user');
                setActiveCameraId('');
                await startScannerOnDevice(scanner, { facingMode: 'user' });
            } else {
                setIsScanning(false);
                setHasPermission(false);
                toast.error('Erro ao iniciar a câmera. Verifique as permissões.');
            }
        }
    };

    const handleToggleTorch = async () => {
        if (!scannerRef.current || !torchSupported) return;
        
        try {
            const nextTorchState = !isTorchOn;
            await scannerRef.current.applyVideoConstraints({
                advanced: [{ torch: nextTorchState } as any]
            });
            setIsTorchOn(nextTorchState);
        } catch (err) {
            console.error('Erro ao alternar lanterna', err);
            toast.error('Não foi possível acionar a lanterna.');
        }
    };

    const handleClose = async () => {
        hasScannedRef.current = true;
        if (scannerRef.current && scannerRef.current.isScanning) {
            try {
                await scannerRef.current.stop();
            } catch {
                // Ignore stop failure
            }
        }
        setIsScanning(false);
        onClose();
    };

    if (!isOpen) return null;

    // Active camera human-readable label
    const activeCameraLabel = cameras.find(c => c.id === activeCameraId)?.label 
        || (currentFacingMode === 'environment' ? 'Câmera Traseira Principal' : 'Câmera Frontal');

    return (
        <div className="mk mk-free">
            <div className="mk-cam" role="dialog" aria-modal="true" aria-label="Ler com a câmera">
                <header>
                    <button type="button" onClick={handleClose} aria-label="Fechar a câmera"><X size={26} /></button>
                    <div>
                        <h2>Ler com a câmera</h2>
                        {hasPermission && <p>{activeCameraLabel}{runningResolution && `, ${runningResolution}`}</p>}
                    </div>
                </header>

                <div className="mk-cam-box aspect-[4/3] min-h-[320px] bg-black overflow-hidden shrink-0">
                    {/* Onde a biblioteca coloca o vídeo */}
                    <div id={containerId} className="absolute inset-0 w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-cover [&_video]:block" />

                    {hasPermission === false && (
                        <div className="mk-cam-msg">
                            <CameraOff size={44} />
                            <h3>A câmera está bloqueada</h3>
                            <p>Libere a câmera para este site nas configurações do navegador. Você ainda pode digitar o código.</p>
                            <button type="button" className="mk-line" onClick={handleClose}>Digitar o código</button>
                        </div>
                    )}
                    {hasPermission === null && (
                        <div className="mk-cam-msg"><RefreshCw size={34} className="mk-spin" /><p>Abrindo a câmera</p></div>
                    )}
                    {isScanning && !isScannedSuccess && <div className="mk-aim"><div /></div>}
                    {isScannedSuccess && <div className="mk-cam-ok"><span>Código lido</span></div>}
                </div>

                {isScanning && <p className="mk-cam-hint">Aponte para o código de barras</p>}
                {torchSupported && (
                    <button type="button" className="mk-line" aria-pressed={isTorchOn} onClick={handleToggleTorch}>
                        {isTorchOn ? <FlashlightOff size={21} /> : <Flashlight size={21} />}{isTorchOn ? 'Apagar lanterna' : 'Acender lanterna'}
                    </button>
                )}
            </div>
        </div>
    );
};
