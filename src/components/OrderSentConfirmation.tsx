import { useRef, useState } from 'react';
import Lottie, { type LottieRefCurrentProps } from 'lottie-react';
import { Check } from 'lucide-react';
import animation from '../assets/order-sent.json';
import { Sheet } from './ui/parts';

export function OrderSentConfirmation({ loadNumber, onClose }: {
    loadNumber: string; onClose: () => void;
}) {
    const lottie = useRef<LottieRefCurrentProps>(null);
    const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    return (
        <Sheet title="Pedido enviado" onClose={onClose}>
            <div className="mk-empty mk-vz mk-okl">
                <div data-testid="order-sent-animation" aria-hidden="true">
                    <Lottie lottieRef={lottie} animationData={animation} loop={false} autoplay={!reducedMotion}
                        onDOMLoaded={() => { if (reducedMotion) lottie.current?.goToAndStop(animation.op - animation.ip - 1, true); }} />
                </div>
                <h2>Carga {loadNumber}</h2>
                <p>O PDF e o Excel ficaram salvos na Administração, em Cargas.</p>
            </div>
            <button type="button" className="mk-go" onClick={onClose}><Check size={21} />Concluir</button>
        </Sheet>
    );
}
