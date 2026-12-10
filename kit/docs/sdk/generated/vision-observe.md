# vision-observe 自动生成契约

接口正本来自锁定平台契约。场景资料见 [接入指南](../guides/vision-observe.md)。

未声明请求/返回 schema 的方法仅有通用 JSON 类型，不能据此推断精确字段。

| 方法 | capability | 版本 | 权限 | 资源 |
| --- | --- | --- | --- | --- |
| `vision.observeLetters` | `vision.observeLetters` | `2.4` | `vision.observe` | `camera` |
| `vision.getObservationPage` | `vision.observationPage` | `1.1` | `vision.observe` | `vision-observation` |
| `vision.getSudokuGamePage` | `vision.sudokuGamePage` | `1.1` | `vision.observe` | `vision-observation` |
| `vision.checkSudokuHand` | `vision.sudokuHandCheck` | `1.2` | `vision.observe` | `camera` |
| `vision.getObservationPreview` | `vision.observationPreview` | `1.3` | `vision.observe` | `vision-observation-preview` |
| `vision.recognizeGestures` | `vision.recognizeGestures` | `1.7` | `vision.observe` | `camera` |
| `vision.detectObjects` | `vision.detectObjects` | `2.3` | `vision.observe` | `camera` |
| `vision.observeSudoku` | `vision.observeSudoku` | `1.0` | `vision.observe` | `camera` |
| `vision.getSudokuPoint` | `vision.sudokuCalibrationPoint` | `1.0` | `vision.observe` | `vision-observation` |
| `vision.getSudokuPaper` | `vision.sudokuPaperPreview` | `1.0` | `vision.observe` | `vision-observation-preview` |
| `vision.getSudokuTransferTrial` | `vision.sudokuTransferTrial` | `1.0` | `vision.observe` | `vision-observation` |
| `vision.getSudokuBatchTrial` | `vision.sudokuBatchTrial` | `1.0` | `vision.observe` | `vision-observation` |
| `vision.getSudokuOpeningMove` | `vision.sudokuOpeningMove` | `1.11` | `vision.observe` | `vision-observation` |
| `vision.observeSudokuSupply` | `vision.observeSudokuSupply` | `1.9` | `vision.observe` | `camera` |
| `vision.getSudokuSupplyTarget` | `vision.sudokuSupplyTarget` | `1.1` | `vision.observe` | `vision-observation` |
| `vision.observePrintedSudoku` | `vision.printedSudoku` | `1.10` | `vision.observe` | `camera` |
| `vision.releaseModel` | `vision.releaseModel` | `1.0` | `vision.observe` | `vision-model` |
| `vision.releaseGestureCamera` | `vision.releaseGestureCamera` | `1.0` | `vision.observe` | `camera` |
| `vision.detectGestureLabels` | `vision.detectGestureLabels` | `1.0` | `vision.observe` | `camera` |
| `vision.observePose` | `vision.observePose` | `1.0` | `vision.observe` | `camera` |

```json
{
  "id": "vision-observe",
  "package": "sdk-plugin-vision-observe",
  "packageVersion": "0.3.0-r198",
  "minimumServiceVersion": "0.3.0-r106",
  "methods": [
    {
      "name": "vision.observeLetters",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "vision.observeLetters",
      "contractVersion": "2.4",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "cleanupDependsOn": [
        "camera-control"
      ],
      "options": {
        "modelIds": [
          "default",
          "v1.8-offline-fp16"
        ],
        "defaultModelId": "default",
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
      "contractVersion": "1.1",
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
      "contractVersion": "1.3",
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
          "input",
          "input-jpeg"
        ],
        "maxDimension": {
          "minimum": 320,
          "maximum": 1920,
          "default": "source-size",
          "rounding": "floor",
          "upscale": false,
          "modes": [
            "annotated",
            "input-jpeg"
          ]
        }
      }
    },
    {
      "name": "vision.recognizeGestures",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "vision.recognizeGestures",
      "contractVersion": "1.7",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "cameras": [
          "board-left",
          "face-front"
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
        "previewMethod": "vision.getObservationPreview",
        "coordinateFrames": {
          "board-left": "projected-pixel",
          "face-front": "camera-pixel"
        },
        "releaseMethod": "vision.releaseGestureCamera",
        "switchPolicy": "release-before-open",
        "inputPreviewAvailable": true,
        "inputPreviewMode": "input-jpeg",
        "classifiers": [
          "rps",
          "17",
          "chinese-number"
        ],
        "defaultClassifier": "rps",
        "gesturesByClassifier": {
          "rps": [
            "Rock",
            "Paper",
            "Scissors",
            "Other"
          ],
          "17": [
            "call",
            "rock",
            "four",
            "thumb_up",
            "ok",
            "one",
            "paper",
            "scissors",
            "rock_horns",
            "stop",
            "three",
            "three2",
            "two_up",
            "grabbing",
            "pinkie",
            "mid_finger",
            "thumb_down",
            "other"
          ],
          "chinese-number": [
            "one",
            "two",
            "three1",
            "three2",
            "three3",
            "four",
            "five",
            "six",
            "seven",
            "eight",
            "nine",
            "ten",
            "other"
          ]
        },
        "imageSources": {
          "board-left": [
            "projected",
            "raw"
          ],
          "face-front": [
            "raw"
          ]
        },
        "defaultImageSources": {
          "board-left": "projected",
          "face-front": "raw"
        },
        "coordinateFramesByImageSource": {
          "projected": "projected-pixel",
          "raw": "camera-pixel"
        },
        "discoveryVersion": "1.6",
        "pagedDiscovery": true,
        "discoveryOptions": {
          "cameras": [
            "board-left",
            "face-front"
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
          "previewMethod": "vision.getObservationPreview",
          "coordinateFrames": {
            "board-left": "projected-pixel",
            "face-front": "camera-pixel"
          },
          "releaseMethod": "vision.releaseGestureCamera",
          "switchPolicy": "release-before-open",
          "inputPreviewAvailable": true,
          "inputPreviewMode": "input-jpeg",
          "classifiers": [
            "rps",
            "17",
            "chinese-number"
          ],
          "defaultClassifier": "rps",
          "gesturesByClassifier": {
            "rps": [
              "Rock",
              "Paper",
              "Scissors",
              "Other"
            ],
            "17": [
              "call",
              "rock",
              "four",
              "thumb_up",
              "ok",
              "one",
              "paper",
              "scissors",
              "rock_horns",
              "stop",
              "three",
              "three2",
              "two_up",
              "grabbing",
              "pinkie",
              "mid_finger",
              "thumb_down",
              "other"
            ],
            "chinese-number": [
              "one",
              "two",
              "three1",
              "three2",
              "three3",
              "four",
              "five",
              "six",
              "seven",
              "eight",
              "nine",
              "ten",
              "other"
            ]
          }
        }
      }
    },
    {
      "name": "vision.detectObjects",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "vision.detectObjects",
      "contractVersion": "2.3",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "modelIds": [
          "default",
          "v1.8-offline-fp16"
        ],
        "defaultModelId": "default",
        "cameras": [
          "board-left"
        ],
        "recognitionScope": "projected-full",
        "objectRegions": [
          "full-frame",
          "game-zone"
        ],
        "defaultObjectRegion": "full-frame",
        "gameZoneInputSize": [
          1046,
          1084
        ],
        "coordinateFrame": "projected-pixel",
        "classCount": 68,
        "classIndexBase": 0,
        "scoreThreshold": {
          "minimum": 0.05,
          "maximum": 1.0,
          "default": 0.75
        },
        "modelScoreFloor": 0.05,
        "nmsIou": 0.5,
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
      "contractVersion": "1.10",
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
        "cleanupGridReference": "cleanupGridObservationId",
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
        "freePlaneAutoSizeOpening": {
          "locator": "printed-game-zone-lines-v1",
          "inputRect": [
            300,
            0,
            1046,
            1084
          ],
          "gridExtentMm": [
            108,
            162,
            243
          ],
          "ocrSource": "same-game-zone"
        },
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
        "ocrScoreThreshold": 0.6,
        "givenReview": "same-frame-mismatch-v1",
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
    },
    {
      "name": "vision.releaseGestureCamera",
      "operation": "control",
      "executionDomain": "camera",
      "capability": "vision.releaseGestureCamera",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "scope": "current-instance",
        "idempotent": true
      }
    },
    {
      "name": "vision.detectGestureLabels",
      "operation": "execute",
      "executionDomain": "camera",
      "capability": "vision.detectGestureLabels",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware",
      "options": {
        "cameras": [
          "face-front"
        ],
        "coordinateFrames": {
          "face-front": "camera-pixel"
        },
        "maxDetections": 4,
        "labels": [
          "grabbing",
          "grip",
          "holy",
          "point",
          "call",
          "three3",
          "timeout",
          "xsign",
          "hand_heart",
          "hand_heart2",
          "little_finger",
          "middle_finger",
          "take_picture",
          "dislike",
          "fist",
          "four",
          "like",
          "mute",
          "ok",
          "one",
          "palm",
          "peace",
          "peace_inverted",
          "rock",
          "stop",
          "stop_inverted",
          "three",
          "three2",
          "two_up",
          "two_up_inverted",
          "three_gun",
          "thumb_index",
          "thumb_index2"
        ],
        "previewMethod": "vision.getObservationPreview",
        "inputPreviewMode": "input-jpeg",
        "releaseMethod": "vision.releaseGestureCamera"
      }
    },
    {
      "name": "vision.observePose",
      "capability": "vision.observePose",
      "contractVersion": "1.0",
      "permission": "vision.observe",
      "executionDomain": "camera",
      "options": {
        "cameras": [
          "face-front"
        ],
        "coordinateFrame": "camera-pixel",
        "keypointLayout": "coco-17",
        "landmarkCount": 17,
        "maxPeople": 10,
        "modelIds": [
          "yolov8n-pose"
        ],
        "defaultModelId": "yolov8n-pose",
        "inputPreviewAvailable": true,
        "previewMethod": "vision.getObservationPreview",
        "inputPreviewMode": "input-jpeg",
        "releaseMethod": "vision.releaseGestureCamera"
      },
      "operation": "execute",
      "resource": "camera",
      "policy": "native.v1",
      "visibility": "web",
      "access": "hardware"
    }
  ],
  "events": []
}
```

## vision.recognizeGestures 请求/返回 schema

字段类型及默认值来自锁定契约；关联约束由调用方运行时校验。

```json
{
  "params": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "camera"
    ],
    "properties": {
      "camera": {
        "enum": [
          "board-left",
          "face-front"
        ]
      },
      "includeVisualization": {
        "type": "boolean"
      },
      "includeInputPreview": {
        "type": "boolean"
      },
      "classifier": {
        "type": "string",
        "enum": [
          "rps",
          "17",
          "chinese-number"
        ],
        "default": "rps",
        "description": "省略时使用 RPS；17 使用 17 类规则另含 other；chinese-number 使用中国数字规则，three1/three2/three3 是数字三的不同手型，不折叠标签。非字符串、null 和未知值无效。"
      },
      "imageSource": {
        "type": "string",
        "enum": [
          "projected",
          "raw"
        ],
        "description": "可选识别输入；省略时 board-left 投正、face-front 原图。Face 不支持 projected。预览与结果使用同一帧、同一坐标系。"
      }
    },
    "allOf": [
      {
        "not": {
          "required": [
            "includeVisualization",
            "includeInputPreview"
          ],
          "properties": {
            "includeVisualization": {
              "const": true
            },
            "includeInputPreview": {
              "const": true
            }
          }
        }
      },
      {
        "if": {
          "properties": {
            "camera": {
              "const": "face-front"
            }
          }
        },
        "then": {
          "properties": {
            "imageSource": {
              "const": "raw"
            }
          }
        }
      }
    ]
  },
  "result": {
    "type": "object",
    "required": [
      "camera",
      "coordinateFrame",
      "width",
      "height",
      "capturedAtMs",
      "inferenceMs",
      "hands",
      "previewAvailable",
      "classifier"
    ],
    "properties": {
      "camera": {
        "enum": [
          "board-left",
          "face-front"
        ]
      },
      "coordinateFrame": {
        "enum": [
          "projected-pixel",
          "camera-pixel"
        ]
      },
      "width": {
        "type": "integer",
        "minimum": 1,
        "maximum": 8192
      },
      "height": {
        "type": "integer",
        "minimum": 1,
        "maximum": 8192
      },
      "capturedAtMs": {
        "type": "number",
        "minimum": 0
      },
      "inferenceMs": {
        "type": "number",
        "minimum": 0
      },
      "hands": {
        "type": "array",
        "maxItems": 4,
        "items": {
          "type": "object",
          "required": [
            "valid",
            "palmBox",
            "palmConfidence",
            "handConfidence",
            "rightHandProbability",
            "rotationDegrees",
            "landmarks",
            "gesture",
            "extendedFingers",
            "extendedCount"
          ],
          "properties": {
            "valid": {
              "type": "boolean"
            },
            "palmBox": {
              "type": "array",
              "minItems": 4,
              "maxItems": 4,
              "items": {
                "type": "number"
              }
            },
            "landmarks": {
              "type": "array",
              "minItems": 21,
              "maxItems": 21,
              "items": {
                "type": "array",
                "minItems": 2,
                "maxItems": 2,
                "items": {
                  "type": "number",
                  "minimum": -1000000,
                  "maximum": 1000000
                }
              }
            },
            "gesture": {
              "enum": [
                "Rock",
                "Paper",
                "Scissors",
                "Other",
                "call",
                "rock",
                "four",
                "thumb_up",
                "ok",
                "one",
                "paper",
                "scissors",
                "rock_horns",
                "stop",
                "three",
                "three2",
                "two_up",
                "grabbing",
                "pinkie",
                "mid_finger",
                "thumb_down",
                "other",
                "two",
                "three1",
                "three3",
                "five",
                "six",
                "seven",
                "eight",
                "nine",
                "ten",
                null
              ]
            },
            "extendedFingers": {
              "oneOf": [
                {
                  "type": "null"
                },
                {
                  "type": "array",
                  "minItems": 5,
                  "maxItems": 5,
                  "items": {
                    "type": "boolean"
                  }
                }
              ]
            },
            "extendedCount": {
              "type": [
                "integer",
                "null"
              ],
              "minimum": 0,
              "maximum": 5
            },
            "rotationDegrees": {
              "type": "number",
              "minimum": -360,
              "maximum": 360
            },
            "palmConfidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "handConfidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "rightHandProbability": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            }
          },
          "allOf": [
            {
              "if": {
                "properties": {
                  "valid": {
                    "const": false
                  }
                }
              },
              "then": {
                "properties": {
                  "gesture": {
                    "type": "null"
                  },
                  "extendedFingers": {
                    "type": "null"
                  },
                  "extendedCount": {
                    "type": "null"
                  }
                }
              },
              "else": {
                "properties": {
                  "gesture": {
                    "type": "string"
                  },
                  "extendedFingers": {
                    "type": "array"
                  },
                  "extendedCount": {
                    "type": "integer"
                  }
                }
              }
            }
          ]
        }
      },
      "previewAvailable": {
        "type": "boolean"
      },
      "observationId": {
        "type": "string",
        "pattern": "^[a-f0-9]{32}$"
      },
      "classifier": {
        "type": "string",
        "enum": [
          "rps",
          "17",
          "chinese-number"
        ]
      },
      "previewMode": {
        "const": "input"
      },
      "imageSource": {
        "type": "string",
        "enum": [
          "projected",
          "raw"
        ],
        "description": "1.7 起回显实际识别输入。可省略仅用于接收旧设备响应；此时沿用相机默认坐标。"
      }
    },
    "allOf": [
      {
        "if": {
          "anyOf": [
            {
              "properties": {
                "camera": {
                  "const": "face-front"
                }
              }
            },
            {
              "required": [
                "imageSource"
              ],
              "properties": {
                "imageSource": {
                  "const": "raw"
                }
              }
            }
          ]
        },
        "then": {
          "properties": {
            "coordinateFrame": {
              "const": "camera-pixel"
            }
          }
        },
        "else": {
          "properties": {
            "coordinateFrame": {
              "const": "projected-pixel"
            }
          }
        }
      },
      {
        "if": {
          "properties": {
            "previewAvailable": {
              "const": true
            }
          }
        },
        "then": {
          "required": [
            "observationId"
          ]
        }
      },
      {
        "if": {
          "properties": {
            "classifier": {
              "const": "rps"
            }
          }
        },
        "then": {
          "properties": {
            "hands": {
              "items": {
                "properties": {
                  "gesture": {
                    "enum": [
                      "Rock",
                      "Paper",
                      "Scissors",
                      "Other",
                      null
                    ]
                  }
                }
              }
            }
          }
        }
      },
      {
        "if": {
          "properties": {
            "classifier": {
              "const": "17"
            }
          }
        },
        "then": {
          "properties": {
            "hands": {
              "items": {
                "properties": {
                  "gesture": {
                    "enum": [
                      "call",
                      "rock",
                      "four",
                      "thumb_up",
                      "ok",
                      "one",
                      "paper",
                      "scissors",
                      "rock_horns",
                      "stop",
                      "three",
                      "three2",
                      "two_up",
                      "grabbing",
                      "pinkie",
                      "mid_finger",
                      "thumb_down",
                      "other",
                      null
                    ]
                  }
                }
              }
            }
          }
        }
      },
      {
        "if": {
          "properties": {
            "classifier": {
              "const": "chinese-number"
            }
          }
        },
        "then": {
          "properties": {
            "hands": {
              "items": {
                "properties": {
                  "gesture": {
                    "enum": [
                      "one",
                      "two",
                      "three1",
                      "three2",
                      "three3",
                      "four",
                      "five",
                      "six",
                      "seven",
                      "eight",
                      "nine",
                      "ten",
                      "other",
                      null
                    ]
                  }
                }
              }
            }
          }
        }
      },
      {
        "if": {
          "properties": {
            "camera": {
              "const": "face-front"
            }
          }
        },
        "then": {
          "properties": {
            "imageSource": {
              "const": "raw"
            }
          }
        }
      }
    ]
  }
}
```

## vision.observePose 请求/返回 schema

字段类型及默认值来自锁定契约；关联约束由调用方运行时校验。

```json
{
  "params": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "camera"
    ],
    "properties": {
      "camera": {
        "const": "face-front"
      },
      "modelId": {
        "const": "yolov8n-pose"
      },
      "includeInputPreview": {
        "type": "boolean",
        "default": false
      }
    }
  },
  "result": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "camera",
      "modelId",
      "frame",
      "inferenceMs",
      "people",
      "previewAvailable"
    ],
    "properties": {
      "camera": {
        "const": "face-front"
      },
      "modelId": {
        "const": "yolov8n-pose"
      },
      "frame": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "captureSessionId",
          "id",
          "capturedAtMs",
          "capturedMonotonicMs",
          "width",
          "height",
          "coordinateFrame",
          "mirrored",
          "source"
        ],
        "properties": {
          "captureSessionId": {
            "type": "string",
            "pattern": "^[0-9a-f]{32}$"
          },
          "id": {
            "type": "integer",
            "minimum": 1,
            "maximum": 9007199254740991
          },
          "capturedAtMs": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "capturedMonotonicMs": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "width": {
            "type": "integer",
            "minimum": 1,
            "maximum": 8192
          },
          "height": {
            "type": "integer",
            "minimum": 1,
            "maximum": 8192
          },
          "coordinateFrame": {
            "const": "camera-pixel"
          },
          "mirrored": {
            "const": false
          },
          "source": {
            "enum": [
              "camera",
              "replay"
            ]
          }
        }
      },
      "inferenceMs": {
        "type": "number",
        "minimum": 0
      },
      "people": {
        "type": "array",
        "maxItems": 10,
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "score",
            "keypoints"
          ],
          "properties": {
            "score": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "keypoints": {
              "type": "array",
              "minItems": 17,
              "maxItems": 17,
              "items": {
                "oneOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "array",
                    "minItems": 3,
                    "maxItems": 3,
                    "prefixItems": [
                      {
                        "type": "number",
                        "minimum": 0
                      },
                      {
                        "type": "number",
                        "minimum": 0
                      },
                      {
                        "type": "number",
                        "minimum": 0,
                        "maximum": 1
                      }
                    ],
                    "items": false
                  }
                ]
              }
            }
          }
        }
      },
      "previewAvailable": {
        "type": "boolean"
      },
      "observationId": {
        "type": "string",
        "pattern": "^[0-9a-f]{32}$"
      }
    },
    "allOf": [
      {
        "if": {
          "properties": {
            "previewAvailable": {
              "const": true
            }
          }
        },
        "then": {
          "required": [
            "observationId"
          ]
        },
        "else": {
          "not": {
            "required": [
              "observationId"
            ]
          }
        }
      }
    ]
  }
}
```
