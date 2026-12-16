import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AcademicReviewBadge, AcademicReviewNotice } from './AcademicReviewNotice';

describe('aviso de la revisión académica', () => {
  it('pendiente: lo dice sin fecha', () => {
    render(<AcademicReviewNotice review={{ status: 'PENDING', reviewed_at: null }} />);
    expect(
      screen.getByText(
        'Pendiente de revisión académica: un revisor académico todavía no ha validado esta versión.',
      ),
    ).toBeInTheDocument();
  });

  it('devuelto y aprobado: con la fecha de la decisión', () => {
    const { rerender } = render(
      <AcademicReviewNotice
        review={{ status: 'CHANGES_REQUESTED', reviewed_at: '2026-12-13T10:00:00Z' }}
      />,
    );
    expect(screen.getByText(/Devuelto para corrección .* 13 de diciembre de 2026/)).toBeVisible();

    rerender(
      <AcademicReviewNotice review={{ status: 'APPROVED', reviewed_at: '2026-12-14T10:00:00Z' }} />,
    );
    expect(
      screen.getByText('Aprobado en la revisión académica del 14 de diciembre de 2026.'),
    ).toBeInTheDocument();
  });

  it('los datos ficticios no muestran nada (ya llevan su aviso)', () => {
    const { container } = render(
      <>
        <AcademicReviewNotice review={{ status: 'NOT_APPLICABLE', reviewed_at: null }} />
        <AcademicReviewBadge review={{ status: 'NOT_APPLICABLE', reviewed_at: null }} />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('la etiqueta compacta lleva el texto completo para los lectores de pantalla', () => {
    render(<AcademicReviewBadge review={{ status: 'PENDING', reviewed_at: null }} />);
    const badge = screen.getByText('Pendiente de revisión');
    expect(badge).toHaveAttribute(
      'title',
      expect.stringMatching(/^Pendiente de revisión académica/),
    );
    expect(badge).toHaveTextContent(
      'Pendiente de revisión: Pendiente de revisión académica: un revisor académico',
    );
  });
});
