import { BalloonPanelView } from 'ckeditor5';

const fitHorizontally = (left, balloonRect, viewportRect) => {
    const maxLeft = viewportRect.right - balloonRect.width;

    return Math.max(viewportRect.left, Math.min(left, maxLeft));
};

const createFittedPosition = (positioningFunction) => (targetRect, balloonRect, viewportRect, limiterRect) => {
    const position = positioningFunction(targetRect, balloonRect, viewportRect, limiterRect);

    if (!position) {
        return null;
    }

    return {
        ...position,
        config: { ...position.config, withArrow: false },
        left: fitHorizontally(position.left, balloonRect, viewportRect),
    };
};

/**
 * CKEditor's default positions are only aligned to the target, so in narrow viewports (e.g. Page Builder's block
 * configuration iframe) a balloon can be cut off at the side edges. Fitted positions are used when no default one fits.
 */
const getFittedBalloonPositions = () => {
    const {
        southArrowNorth,
        southArrowNorthMiddleWest,
        southArrowNorthMiddleEast,
        southArrowNorthWest,
        southArrowNorthEast,
        northArrowSouth,
        northArrowSouthMiddleWest,
        northArrowSouthMiddleEast,
        northArrowSouthWest,
        northArrowSouthEast,
        viewportStickyNorth,
    } = BalloonPanelView.defaultPositions;

    return [
        southArrowNorth,
        southArrowNorthMiddleWest,
        southArrowNorthMiddleEast,
        southArrowNorthWest,
        southArrowNorthEast,
        northArrowSouth,
        northArrowSouthMiddleWest,
        northArrowSouthMiddleEast,
        northArrowSouthWest,
        northArrowSouthEast,
        createFittedPosition(southArrowNorth),
        createFittedPosition(northArrowSouth),
        createFittedPosition(viewportStickyNorth),
    ];
};

const fitBalloonContentHeight = (contentNode, viewportTopOffset = 0) => {
    contentNode.style.removeProperty('max-height');
    contentNode.style.removeProperty('overflow-y');

    const availableHeight = window.innerHeight - viewportTopOffset - 2 * BalloonPanelView.stickyVerticalOffset;

    if (contentNode.offsetHeight > availableHeight) {
        contentNode.style.maxHeight = `${availableHeight}px`;
        contentNode.style.overflowY = 'auto';
    }
};

export { getFittedBalloonPositions, fitBalloonContentHeight };
