# vision-observe 自动生成契约

接口正本来自锁定平台契约。场景资料见 [接入指南](../guides/vision-observe.md)。

未声明请求/返回 schema 的方法仅有通用 JSON 类型，不能据此推断精确字段。

| 方法 | capability | 版本 | 权限 | 资源 |
| --- | --- | --- | --- | --- |
| `vision.observeLetters` | `vision.observeLetters` | `2.3` | `vision.observe` | `camera` |
| `vision.getObservationPage` | `vision.observationPage` | `1.0` | `vision.observe` | `vision-observation` |
| `vision.getSudokuGamePage` | `vision.sudokuGamePage` | `1.1` | `vision.observe` | `vision-observation` |
| `vision.checkSudokuHand` | `vision.sudokuHandCheck` | `1.2` | `vision.observe` | `camera` |
| `vision.getObservationPreview` | `vision.observationPreview` | `1.1` | `vision.observe` | `vision-observation-preview` |
| `vision.recognizeGestures` | `vision.recognizeGestures` | `1.2` | `vision.observe` | `camera` |
| `vision.detectObjects` | `vision.detectObjects` | `2.1` | `vision.observe` | `camera` |
| `vision.observeSudoku` | `vision.observeSudoku` | `1.0` | `vision.observe` | `camera` |
| `vision.getSudokuPoint` | `vision.sudokuCalibrationPoint` | `1.0` | `vision.observe` | `vision-observation` |
| `vision.getSudokuPaper` | `vision.sudokuPaperPreview` | `1.0` | `vision.observe` | `vision-observation-preview` |
| `vision.getSudokuTransferTrial` | `vision.sudokuTransferTrial` | `1.0` | `vision.observe` | `vision-observation` |
| `vision.getSudokuBatchTrial` | `vision.sudokuBatchTrial` | `1.0` | `vision.observe` | `vision-observation` |
| `vision.getSudokuOpeningMove` | `vision.sudokuOpeningMove` | `1.11` | `vision.observe` | `vision-observation` |
| `vision.observeSudokuSupply` | `vision.observeSudokuSupply` | `1.9` | `vision.observe` | `camera` |
| `vision.getSudokuSupplyTarget` | `vision.sudokuSupplyTarget` | `1.1` | `vision.observe` | `vision-observation` |
| `vision.observePrintedSudoku` | `vision.printedSudoku` | `1.8` | `vision.observe` | `camera` |
| `vision.releaseModel` | `vision.releaseModel` | `1.0` | `vision.observe` | `vision-model` |

```json
{
  "id": "vision-observe",
  "package": "sdk-plugin-vision-observe",
  "packageVersion": "0.3.0-r120",
  "minimumServiceVersion": "0.3.0-r69",
  "methods": [
    {
      "name": "vision.observeLetters",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "vision.observeLetters",
      "contractVersion": "2.3",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "cleanupDependsOn": [
        "camera-control"
      ],
      "options": {
        "cameras": [
          "board-left"
        ],
        "recognitionScope": "game-zones",
        "coordinateFrame": "projected-normalized",
        "handDetectionAvailable": true,
        "handScope": "game-zone",
        "regions": [
          "word-game",
          "wait-game",
          "discard-left",
          "discard-right",
          "boundary",
          "outside"
        ],
        "pageMethod": "vision.getObservationPage",
        "pageSize": 4,
        "previewMethod": "vision.getObservationPreview",
        "previewModes": [
          "annotated",
          "input"
        ],
        "experimental": true,
        "handRegions": [
          "board",
          "game-zone",
          "word-zone",
          "wait-zone"
        ],
        "defaultHandRegion": "game-zone",
        "letterRegions": [
          "full-frame",
          "game-zone"
        ],
        "defaultLetterRegion": "full-frame",
        "defaultIncludePreview": false
      }
    },
    {
      "name": "vision.getObservationPage",
      "operation": "read",
      "executionDomain": "vision-observation",
      "capability": "vision.observationPage",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "vision-observation",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "vision.getSudokuGamePage",
      "operation": "read",
      "executionDomain": "vision-observation",
      "capability": "vision.sudokuGamePage",
      "contractVersion": "1.1",
      "permission": "vision.observe",
      "resource": "vision-observation",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read",
      "options": {
        "encoding": "sudoku-workspace-candidates-v1",
        "pageSize": 12,
        "containsAllCandidateClasses": true,
        "includesPipelineTimings": true,
        "includesOccupancy": false,
        "capturesNewFrame": false,
        "motionEligible": false,
        "heightAwareCoordinates": true
      }
    },
    {
      "name": "vision.checkSudokuHand",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "vision.sudokuHandCheck",
      "contractVersion": "1.2",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "camera": "board-left",
        "freshFrameRequired": true,
        "updatesDigitObservation": false,
        "motionEligible": false,
        "supportsTargetZones": true,
        "motionHandPolicy": "source-target-palm-overlap-v1",
        "maximumZones": 2
      }
    },
    {
      "name": "vision.getObservationPreview",
      "operation": "read",
      "executionDomain": "vision-observation-preview",
      "capability": "vision.observationPreview",
      "contractVersion": "1.1",
      "permission": "vision.observe",
      "resource": "vision-observation-preview",
      "policy": "output.v1",
      "resourceRules": {
        "mediaTypes": [
          "image/jpeg",
          "image/png"
        ],
        "maxBytes": 8388608,
        "maxWidth": 4096,
        "maxHeight": 4096,
        "retain": 2
      },
      "visibility": "web",
      "access": "read",
      "options": {
        "modes": [
          "annotated",
          "input"
        ]
      }
    },
    {
      "name": "vision.recognizeGestures",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "vision.recognizeGestures",
      "contractVersion": "1.2",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "cameras": [
          "board-left"
        ],
        "coordinateFrame": "projected-pixel",
        "maxHands": 4,
        "landmarkCount": 21,
        "gestures": [
          "Rock",
          "Paper",
          "Scissors",
          "Other"
        ],
        "fingerOrder": [
          "thumb",
          "index",
          "middle",
          "ring",
          "pinky"
        ],
        "experimental": true,
        "visualizationAvailable": true,
        "previewMethod": "vision.getObservationPreview"
      }
    },
    {
      "name": "vision.detectObjects",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "vision.detectObjects",
      "contractVersion": "2.1",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "cameras": [
          "board-left"
        ],
        "recognitionScope": "projected-full",
        "coordinateFrame": "projected-pixel",
        "classCount": 68,
        "classIndexBase": 0,
        "scoreThreshold": {
          "minimum": 0.05,
          "maximum": 1.0,
          "default": 0.75
        },
        "modelScoreFloor": 0.05,
        "nmsIou": 0.6,
        "pageMethod": "vision.getObservationPage",
        "pageSize": 4,
        "previewMethod": "vision.getObservationPreview",
        "previewModes": [
          "annotated",
          "input"
        ],
        "motionEligible": false,
        "experimental": true,
        "projectionProfile": "survival-remap",
        "reviewThreshold": {
          "minimum": 0.05,
          "maximumExclusive": "scoreThreshold",
          "lowerInclusive": false
        },
        "lowConfidenceReview": true
      }
    },
    {
      "name": "vision.observeSudoku",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "vision.observeSudoku",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "cameras": [
          "board-left"
        ],
        "layout": "sudoku-27mm-243mm-v1",
        "paperPlaneMm": 0,
        "tileHeightMm": 5,
        "handDetectionAvailable": true,
        "motionEligible": false,
        "calibrationOnly": true,
        "pageMethod": "vision.getObservationPage",
        "pointMethod": "vision.getSudokuPoint",
        "paperPreviewMethod": "vision.getSudokuPaper",
        "previewMethod": "vision.getObservationPreview",
        "motionHandPolicy": "source-target-palm-overlap-v1",
        "calibrationProfile": "sudoku-original-r4-v1",
        "calibrationSource": "plugin-bundled",
        "requiresMatchingSeed": true
      }
    },
    {
      "name": "vision.getSudokuPoint",
      "operation": "read",
      "executionDomain": "vision-observation",
      "capability": "vision.sudokuCalibrationPoint",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "vision-observation",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read",
      "options": {
        "purpose": "sudoku-five-point-calibration",
        "allowedMotion": "move-only",
        "maxSpeed": 2,
        "boardModes": [
          1,
          7
        ],
        "requiresCurrentArmStatus": true,
        "requiresEmptyTool": true,
        "graspAvailable": false
      }
    },
    {
      "name": "vision.getSudokuPaper",
      "operation": "read",
      "executionDomain": "vision-observation-preview",
      "capability": "vision.sudokuPaperPreview",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "vision-observation-preview",
      "policy": "output.v1",
      "resourceRules": {
        "mediaTypes": [
          "image/png"
        ],
        "maxBytes": 8388608,
        "maxWidth": 4096,
        "maxHeight": 4096,
        "retain": 2
      },
      "visibility": "web",
      "access": "read"
    },
    {
      "name": "vision.getSudokuTransferTrial",
      "operation": "read",
      "executionDomain": "vision-observation",
      "capability": "vision.sudokuTransferTrial",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "vision-observation",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read",
      "options": {
        "purpose": "sudoku-single-transfer-trial",
        "source": [
          1,
          1
        ],
        "target": [
          5,
          5
        ],
        "digit": 1,
        "confidenceExclusiveMinimum": 0.7,
        "requiresFivePointAcceptance": true,
        "requiresOperatorCenteredSource": true,
        "requiresOperatorEmptyTarget": true,
        "motionEligible": false,
        "motionHandPolicy": "source-target-palm-overlap-v1"
      }
    },
    {
      "name": "vision.getSudokuBatchTrial",
      "operation": "read",
      "executionDomain": "vision-observation",
      "capability": "vision.sudokuBatchTrial",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "vision-observation",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read",
      "options": {
        "recipeId": "sudoku-five-cells-234-v1",
        "steps": 3,
        "stateIndices": [
          0,
          1,
          2,
          3
        ],
        "finalStateIndex": 3,
        "digits": [
          2,
          3,
          4
        ],
        "confidenceExclusiveMinimum": 0.7,
        "requiresFivePointAcceptance": true,
        "requiresSingleTrialAcceptance": true,
        "requiresInitialLayoutConfirmation": true,
        "requiresPreviousStepVerification": true,
        "resumeAfterRestart": false,
        "motionEligible": false,
        "motionHandPolicy": "source-target-palm-overlap-v1"
      }
    },
    {
      "name": "vision.getSudokuOpeningMove",
      "operation": "read",
      "executionDomain": "vision-observation",
      "capability": "vision.sudokuOpeningMove",
      "contractVersion": "1.11",
      "permission": "vision.observe",
      "resource": "vision-observation",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read",
      "options": {
        "purpose": "sudoku-board-opening-v1",
        "sourceRegions": [
          "board",
          "tray-opposite-controls",
          "tray-controls"
        ],
        "destinationRegions": [
          "board"
        ],
        "digits": [
          1,
          2,
          3,
          4,
          5,
          6,
          7,
          8,
          9
        ],
        "confidenceExclusiveMinimum": 0.7,
        "requiresCurrentFrameNoHand": false,
        "requiresFivePointAcceptance": true,
        "requiresCurrentArmStatus": true,
        "graspStrategy": "detection-box-center",
        "gridFitProfile": "selection-regularized-grid-v1",
        "boxGraspAvailable": false,
        "motionEligible": false,
        "sourceCellNotRequired": true,
        "ownerPolicy": "target-game-cells-only",
        "sourceOverlapPolicy": "word-games-min-box-area-v1",
        "maximumSourceOverlapFraction": 0.5,
        "allowsSourceTargetOverlap": true,
        "boxPlanningAvailable": true,
        "requiresSupplyMotionAcceptance": true,
        "sourceCenterPolicy": "selected-top-face-two-size-v3",
        "fixedSourceOffsetMm": 0,
        "motionHandPolicy": "source-target-palm-overlap-v1",
        "sourceCenterEvidence": true,
        "heightAwareCoordinates": true,
        "sourceRefinementOnDemand": true,
        "sourceTopFaceSizesMm": [
          [
            18,
            20
          ],
          [
            20,
            20
          ]
        ],
        "printedPaperCleanup": {
          "evidencePolicy": "current-printed-frame-v1",
          "requiresFivePointAcceptance": false,
          "sourceRegion": "board",
          "gridSizes": [
            4,
            6,
            9
          ],
          "destinationRegions": [
            "board",
            "discard-left"
          ],
          "fixedDiscardPoints": 36,
          "minimumPaperClearanceMm": 27
        }
      }
    },
    {
      "name": "vision.observeSudokuSupply",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "vision.observeSudokuSupply",
      "contractVersion": "1.9",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "camera": "board-left",
        "layoutId": "sudoku-workspace-continuous-v1",
        "regionIds": [
          "board",
          "tray-opposite-controls",
          "tray-controls"
        ],
        "coordinateFrame": "sudoku-workspace-pixel",
        "diagnosticOnly": true,
        "motionEligible": false,
        "trustedEmpty": false,
        "scoreThreshold": 0.7,
        "modelScoreFloor": 0.05,
        "pageSize": 4,
        "previewMethod": "vision.getObservationPreview",
        "previewModes": [
          "annotated",
          "input"
        ],
        "experimental": true,
        "modelInputProfile": "workspace960-center114-v1",
        "modelInputSize": [
          960,
          960
        ],
        "inputPreviewSize": [
          960,
          960
        ],
        "boxCenterReferenceDiagnostic": true,
        "armReferenceFrame": "arm-reference-physical",
        "gridFitProfile": "selection-regularized-grid-v1",
        "minimumVisibleLinesPerAxis": 4,
        "minimumSelectedPoints": 16,
        "minimumSpanIntervals": 6,
        "minimumEvidenceCoverageRatio": 0.35,
        "regularizationLambda": 10,
        "occupancyProfile": "sudoku-empty-reference-v1",
        "occupancySeparatePage": true,
        "referenceActions": [
          "none",
          "start-empty",
          "finish-empty"
        ],
        "referenceMaxAgeMs": 1800000,
        "handRegionPolicy": "raw-palm-digit-box-overlap-v1",
        "handRegionMarginPx": 4,
        "motionHandPolicy": "source-target-palm-overlap-v1",
        "includesSourceAndTargetHandMasks": true,
        "sourceCenterPolicy": "tile-body-region-or-detection-center-v2",
        "sourceCenterOverlay": true,
        "workspacePreviewSize": [
          960,
          720
        ],
        "displayPlaneHeightPhysicalUpMm": 0,
        "workspaceBoundsMm": [
          -103,
          -72,
          347,
          265.5
        ],
        "inferencePasses": 1,
        "coordinatePolicy": "paper-view-ray-height-v1",
        "calibrationProfile": "sudoku-original-r4-v1",
        "calibrationSource": "plugin-bundled",
        "requiresMatchingSeed": true
      }
    },
    {
      "name": "vision.getSudokuSupplyTarget",
      "operation": "read",
      "executionDomain": "vision-observation",
      "capability": "vision.sudokuSupplyTarget",
      "contractVersion": "1.1",
      "permission": "vision.observe",
      "resource": "vision-observation",
      "policy": "native.v1",
      "visibility": "web",
      "access": "read",
      "options": {
        "frame": "arm-world",
        "unit": "mm",
        "targetFootprintMm": 24,
        "motionEligible": false,
        "motionHandPolicy": "source-target-palm-overlap-v1"
      }
    },
    {
      "name": "vision.observePrintedSudoku",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "vision.printedSudoku",
      "contractVersion": "1.8",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "camera": "board-left",
        "layoutId": "sudoku-paper-origin4-v1",
        "paperGridSize": 4,
        "pitchMm": 27,
        "sharedOriginWithGridSize": 9,
        "gridFitProfile": "selection-regularized-grid-v1",
        "recognizer": "ppocrv6-tiny-rec-rv1126b-fp16-logits-v1",
        "printedDigitsImmutable": true,
        "motionEligible": false,
        "timingProfile": "paper-stages-v1",
        "digitProjectionByMode": {
          "free-plane-v1": {
            "profile": "survival-remap",
            "heightMm": -5,
            "coordinatePolicy": "word-game-tile-plane-v1",
            "postDetectionBoardHeightCorrection": false
          },
          "fixed-origin-v1": {
            "coordinatePolicy": "paper-view-ray-height-v1"
          }
        },
        "gridEvidencePolicy": "printed-line-evidence-v4",
        "minimumMeasuredIntersections": 6,
        "minimumLinesPerAxis": 2,
        "minimumAxisSpanCells": 3,
        "minimumEvidenceCoverageRatio": 0.35,
        "calibrationProfile": "sudoku-original-r4-v1",
        "calibrationSource": "localization-mode-specific-v1",
        "requiresMatchingSeed": false,
        "localizationModes": [
          "fixed-origin-v1",
          "free-plane-v1"
        ],
        "freePaperOrientation": "upright-small-angle-v1",
        "freePaperWorkspaceBoundsMm": [
          0,
          0,
          243,
          243
        ],
        "freePaperPoseGuard": true,
        "gridSizes": [
          4,
          6,
          9
        ],
        "autoGridSize": true,
        "boxShapes": {
          "4": [
            2,
            2
          ],
          "6": [
            2,
            3
          ],
          "9": [
            3,
            3
          ]
        },
        "candidatePageSize": 24,
        "cleanupDestinationRegions": [
          "board",
          "discard-left"
        ],
        "ocrScoreThreshold": 0.7,
        "paperNineFitModel": "weighted-plane-affine-v1",
        "calibrationSourceByMode": {
          "fixed-origin-v1": "plugin-bundled",
          "free-plane-v1": "device-go13-v1"
        },
        "requiresMatchingSeedByMode": {
          "fixed-origin-v1": true,
          "free-plane-v1": false
        }
      }
    },
    {
      "name": "vision.releaseModel",
      "operation": "control",
      "executionDomain": "vision-model",
      "capability": "vision.releaseModel",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "vision-model",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "models": [
          "letters",
          "palm",
          "gestures"
        ]
      }
    }
  ],
  "events": []
}
```
