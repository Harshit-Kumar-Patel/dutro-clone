import { useLocation, useNavigate } from 'react-router-dom';
import { Button, Modal } from '../components/ui';
import { WELCOME_COPY } from './content';
import { stepForLocation } from './progress';
import { useGuide } from './store';
import { useGuideProgress } from './useGuideProgress';

export function Welcome() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { companyId, userId, prefs } = useGuideProgress();
  const setWelcomed = useGuide((s) => s.setWelcomed);
  const setOn = useGuide((s) => s.setOn);

  const currentStep = stepForLocation(pathname, search);
  const open = prefs.on && !prefs.welcomed && currentStep !== null;

  const handleClose = () => {
    setWelcomed(userId, true);
  };

  const handleShowMe = () => {
    setWelcomed(userId, true);
    navigate(`/c/${companyId}/profile?tab=overview`);
  };

  const handleKnowMyWay = () => {
    setWelcomed(userId, true);
    setOn(userId, false);
  };

  return (
    <Modal
      open={open}
      title={WELCOME_COPY.title}
      onClose={handleClose}
      width={460}
      footer={
        <>
          <Button variant="outline" onClick={handleKnowMyWay}>
            {WELCOME_COPY.secondary}
          </Button>
          <Button variant="primary" onClick={handleShowMe}>
            {WELCOME_COPY.primary}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-head">{WELCOME_COPY.body}</p>
      <p className="text-xs text-muted">{WELCOME_COPY.small}</p>
    </Modal>
  );
}
