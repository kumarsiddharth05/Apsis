import React from 'react';
import { ValidatedDirective } from '../../parser/directiveParser';
import { TelemetryLab } from './TelemetryLab';
import { ScaleLab } from './ScaleLab';
import { OrbitLab } from './OrbitLab';
import { RelativityLab } from './RelativityLab';
import { TransferLab } from './TransferLab';
import { HrDiagramLab } from './HrDiagramLab';
import { SpectrumLab } from './SpectrumLab';
import { TimelineLab } from './TimelineLab';
import { NasaMediaLab } from './NasaMediaLab';

interface DirectiveRendererProps {
  labId: string;
  directive: ValidatedDirective;
  onStateChange?: (labId: string, type: string, summary: string, json: Record<string, unknown>) => void;
}

export const DirectiveRenderer: React.FC<DirectiveRendererProps> = React.memo(
  ({ labId, directive, onStateChange }) => {
    switch (directive.type) {
      case 'telemetry':
        return (
          <TelemetryLab
            labId={labId}
            initialBodyId={directive.bodyId}
            onStateChange={onStateChange}
          />
        );
      case 'scale':
        return (
          <ScaleLab
            labId={labId}
            initialObjects={directive.objects}
            initialMode={directive.mode}
            onStateChange={onStateChange}
          />
        );
      case 'orbit':
        return (
          <OrbitLab
            labId={labId}
            initialMass={directive.centralMass}
            initialA={directive.a}
            initialE={directive.e}
            bodyLabel={directive.bodyLabel}
            onStateChange={onStateChange}
          />
        );
      case 'relativity':
        return (
          <RelativityLab
            labId={labId}
            initialMode={directive.mode}
            initialValue={directive.value}
            onStateChange={onStateChange}
          />
        );
      case 'transfer':
        return (
          <TransferLab
            labId={labId}
            initialFromId={directive.fromId}
            initialToId={directive.toId}
            onStateChange={onStateChange}
          />
        );
      case 'hr_diagram':
        return (
          <HrDiagramLab
            labId={labId}
            initialHighlight={directive.highlight}
            onStateChange={onStateChange}
          />
        );
      case 'spectrum':
        return (
          <SpectrumLab
            labId={labId}
            initialZ={directive.z}
            initialLineId={directive.lineId}
            onStateChange={onStateChange}
          />
        );
      case 'timeline':
        return (
          <TimelineLab
            labId={labId}
            initialScope={directive.scope}
            initialFocus={directive.focus}
          />
        );
      case 'media':
        return <NasaMediaLab query={directive.query} caption={directive.caption} />;
      default:
        return null;
    }
  }
);

DirectiveRenderer.displayName = 'DirectiveRenderer';
