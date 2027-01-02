/*
 * @name Lampa Sync
 * @description Lampa client integration for Simkl AUTH V2, playback scrobbling and Watchlist synchronization.
 * @version 0.1.7-alpha.7
 */
(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __commonJS = (cb, mod) => function __require2() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key2 of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key2) && key2 !== except)
          __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // node_modules/qrcode-generator/qrcode.js
  var require_qrcode = __commonJS({
    "node_modules/qrcode-generator/qrcode.js"(exports, module) {
      var qrcode2 = (function() {
        var qrcode3 = function(typeNumber, errorCorrectionLevel) {
          var PAD0 = 236;
          var PAD1 = 17;
          var _typeNumber = typeNumber;
          var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
          var _modules = null;
          var _moduleCount = 0;
          var _dataCache = null;
          var _dataList = [];
          var _this = {};
          var makeImpl = function(test, maskPattern) {
            _moduleCount = _typeNumber * 4 + 17;
            _modules = (function(moduleCount) {
              var modules = new Array(moduleCount);
              for (var row = 0; row < moduleCount; row += 1) {
                modules[row] = new Array(moduleCount);
                for (var col = 0; col < moduleCount; col += 1) {
                  modules[row][col] = null;
                }
              }
              return modules;
            })(_moduleCount);
            setupPositionProbePattern(0, 0);
            setupPositionProbePattern(_moduleCount - 7, 0);
            setupPositionProbePattern(0, _moduleCount - 7);
            setupPositionAdjustPattern();
            setupTimingPattern();
            setupTypeInfo(test, maskPattern);
            if (_typeNumber >= 7) {
              setupTypeNumber(test);
            }
            if (_dataCache == null) {
              _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
            }
            mapData(_dataCache, maskPattern);
          };
          var setupPositionProbePattern = function(row, col) {
            for (var r = -1; r <= 7; r += 1) {
              if (row + r <= -1 || _moduleCount <= row + r) continue;
              for (var c = -1; c <= 7; c += 1) {
                if (col + c <= -1 || _moduleCount <= col + c) continue;
                if (0 <= r && r <= 6 && (c == 0 || c == 6) || 0 <= c && c <= 6 && (r == 0 || r == 6) || 2 <= r && r <= 4 && 2 <= c && c <= 4) {
                  _modules[row + r][col + c] = true;
                } else {
                  _modules[row + r][col + c] = false;
                }
              }
            }
          };
          var getBestMaskPattern = function() {
            var minLostPoint = 0;
            var pattern = 0;
            for (var i = 0; i < 8; i += 1) {
              makeImpl(true, i);
              var lostPoint = QRUtil.getLostPoint(_this);
              if (i == 0 || minLostPoint > lostPoint) {
                minLostPoint = lostPoint;
                pattern = i;
              }
            }
            return pattern;
          };
          var setupTimingPattern = function() {
            for (var r = 8; r < _moduleCount - 8; r += 1) {
              if (_modules[r][6] != null) {
                continue;
              }
              _modules[r][6] = r % 2 == 0;
            }
            for (var c = 8; c < _moduleCount - 8; c += 1) {
              if (_modules[6][c] != null) {
                continue;
              }
              _modules[6][c] = c % 2 == 0;
            }
          };
          var setupPositionAdjustPattern = function() {
            var pos = QRUtil.getPatternPosition(_typeNumber);
            for (var i = 0; i < pos.length; i += 1) {
              for (var j = 0; j < pos.length; j += 1) {
                var row = pos[i];
                var col = pos[j];
                if (_modules[row][col] != null) {
                  continue;
                }
                for (var r = -2; r <= 2; r += 1) {
                  for (var c = -2; c <= 2; c += 1) {
                    if (r == -2 || r == 2 || c == -2 || c == 2 || r == 0 && c == 0) {
                      _modules[row + r][col + c] = true;
                    } else {
                      _modules[row + r][col + c] = false;
                    }
                  }
                }
              }
            }
          };
          var setupTypeNumber = function(test) {
            var bits = QRUtil.getBCHTypeNumber(_typeNumber);
            for (var i = 0; i < 18; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
            }
            for (var i = 0; i < 18; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
            }
          };
          var setupTypeInfo = function(test, maskPattern) {
            var data = _errorCorrectionLevel << 3 | maskPattern;
            var bits = QRUtil.getBCHTypeInfo(data);
            for (var i = 0; i < 15; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              if (i < 6) {
                _modules[i][8] = mod;
              } else if (i < 8) {
                _modules[i + 1][8] = mod;
              } else {
                _modules[_moduleCount - 15 + i][8] = mod;
              }
            }
            for (var i = 0; i < 15; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              if (i < 8) {
                _modules[8][_moduleCount - i - 1] = mod;
              } else if (i < 9) {
                _modules[8][15 - i - 1 + 1] = mod;
              } else {
                _modules[8][15 - i - 1] = mod;
              }
            }
            _modules[_moduleCount - 8][8] = !test;
          };
          var mapData = function(data, maskPattern) {
            var inc = -1;
            var row = _moduleCount - 1;
            var bitIndex = 7;
            var byteIndex = 0;
            var maskFunc = QRUtil.getMaskFunction(maskPattern);
            for (var col = _moduleCount - 1; col > 0; col -= 2) {
              if (col == 6) col -= 1;
              while (true) {
                for (var c = 0; c < 2; c += 1) {
                  if (_modules[row][col - c] == null) {
                    var dark = false;
                    if (byteIndex < data.length) {
                      dark = (data[byteIndex] >>> bitIndex & 1) == 1;
                    }
                    var mask = maskFunc(row, col - c);
                    if (mask) {
                      dark = !dark;
                    }
                    _modules[row][col - c] = dark;
                    bitIndex -= 1;
                    if (bitIndex == -1) {
                      byteIndex += 1;
                      bitIndex = 7;
                    }
                  }
                }
                row += inc;
                if (row < 0 || _moduleCount <= row) {
                  row -= inc;
                  inc = -inc;
                  break;
                }
              }
            }
          };
          var createBytes = function(buffer, rsBlocks) {
            var offset = 0;
            var maxDcCount = 0;
            var maxEcCount = 0;
            var dcdata = new Array(rsBlocks.length);
            var ecdata = new Array(rsBlocks.length);
            for (var r = 0; r < rsBlocks.length; r += 1) {
              var dcCount = rsBlocks[r].dataCount;
              var ecCount = rsBlocks[r].totalCount - dcCount;
              maxDcCount = Math.max(maxDcCount, dcCount);
              maxEcCount = Math.max(maxEcCount, ecCount);
              dcdata[r] = new Array(dcCount);
              for (var i = 0; i < dcdata[r].length; i += 1) {
                dcdata[r][i] = 255 & buffer.getBuffer()[i + offset];
              }
              offset += dcCount;
              var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
              var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);
              var modPoly = rawPoly.mod(rsPoly);
              ecdata[r] = new Array(rsPoly.getLength() - 1);
              for (var i = 0; i < ecdata[r].length; i += 1) {
                var modIndex = i + modPoly.getLength() - ecdata[r].length;
                ecdata[r][i] = modIndex >= 0 ? modPoly.getAt(modIndex) : 0;
              }
            }
            var totalCodeCount = 0;
            for (var i = 0; i < rsBlocks.length; i += 1) {
              totalCodeCount += rsBlocks[i].totalCount;
            }
            var data = new Array(totalCodeCount);
            var index = 0;
            for (var i = 0; i < maxDcCount; i += 1) {
              for (var r = 0; r < rsBlocks.length; r += 1) {
                if (i < dcdata[r].length) {
                  data[index] = dcdata[r][i];
                  index += 1;
                }
              }
            }
            for (var i = 0; i < maxEcCount; i += 1) {
              for (var r = 0; r < rsBlocks.length; r += 1) {
                if (i < ecdata[r].length) {
                  data[index] = ecdata[r][i];
                  index += 1;
                }
              }
            }
            return data;
          };
          var createData = function(typeNumber2, errorCorrectionLevel2, dataList) {
            var rsBlocks = QRRSBlock.getRSBlocks(typeNumber2, errorCorrectionLevel2);
            var buffer = qrBitBuffer();
            for (var i = 0; i < dataList.length; i += 1) {
              var data = dataList[i];
              buffer.put(data.getMode(), 4);
              buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber2));
              data.write(buffer);
            }
            var totalDataCount = 0;
            for (var i = 0; i < rsBlocks.length; i += 1) {
              totalDataCount += rsBlocks[i].dataCount;
            }
            if (buffer.getLengthInBits() > totalDataCount * 8) {
              throw "code length overflow. (" + buffer.getLengthInBits() + ">" + totalDataCount * 8 + ")";
            }
            if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
              buffer.put(0, 4);
            }
            while (buffer.getLengthInBits() % 8 != 0) {
              buffer.putBit(false);
            }
            while (true) {
              if (buffer.getLengthInBits() >= totalDataCount * 8) {
                break;
              }
              buffer.put(PAD0, 8);
              if (buffer.getLengthInBits() >= totalDataCount * 8) {
                break;
              }
              buffer.put(PAD1, 8);
            }
            return createBytes(buffer, rsBlocks);
          };
          _this.addData = function(data, mode) {
            mode = mode || "Byte";
            var newData = null;
            switch (mode) {
              case "Numeric":
                newData = qrNumber(data);
                break;
              case "Alphanumeric":
                newData = qrAlphaNum(data);
                break;
              case "Byte":
                newData = qr8BitByte(data);
                break;
              case "Kanji":
                newData = qrKanji(data);
                break;
              default:
                throw "mode:" + mode;
            }
            _dataList.push(newData);
            _dataCache = null;
          };
          _this.isDark = function(row, col) {
            if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
              throw row + "," + col;
            }
            return _modules[row][col];
          };
          _this.getModuleCount = function() {
            return _moduleCount;
          };
          _this.make = function() {
            if (_typeNumber < 1) {
              var typeNumber2 = 1;
              for (; typeNumber2 < 40; typeNumber2++) {
                var rsBlocks = QRRSBlock.getRSBlocks(typeNumber2, _errorCorrectionLevel);
                var buffer = qrBitBuffer();
                for (var i = 0; i < _dataList.length; i++) {
                  var data = _dataList[i];
                  buffer.put(data.getMode(), 4);
                  buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber2));
                  data.write(buffer);
                }
                var totalDataCount = 0;
                for (var i = 0; i < rsBlocks.length; i++) {
                  totalDataCount += rsBlocks[i].dataCount;
                }
                if (buffer.getLengthInBits() <= totalDataCount * 8) {
                  break;
                }
              }
              _typeNumber = typeNumber2;
            }
            makeImpl(false, getBestMaskPattern());
          };
          _this.createTableTag = function(cellSize, margin) {
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            var qrHtml = "";
            qrHtml += '<table style="';
            qrHtml += " border-width: 0px; border-style: none;";
            qrHtml += " border-collapse: collapse;";
            qrHtml += " padding: 0px; margin: " + margin + "px;";
            qrHtml += '">';
            qrHtml += "<tbody>";
            for (var r = 0; r < _this.getModuleCount(); r += 1) {
              qrHtml += "<tr>";
              for (var c = 0; c < _this.getModuleCount(); c += 1) {
                qrHtml += '<td style="';
                qrHtml += " border-width: 0px; border-style: none;";
                qrHtml += " border-collapse: collapse;";
                qrHtml += " padding: 0px; margin: 0px;";
                qrHtml += " width: " + cellSize + "px;";
                qrHtml += " height: " + cellSize + "px;";
                qrHtml += " background-color: ";
                qrHtml += _this.isDark(r, c) ? "#000000" : "#ffffff";
                qrHtml += ";";
                qrHtml += '"/>';
              }
              qrHtml += "</tr>";
            }
            qrHtml += "</tbody>";
            qrHtml += "</table>";
            return qrHtml;
          };
          _this.createSvgTag = function(cellSize, margin, alt, title) {
            var opts = {};
            if (typeof arguments[0] == "object") {
              opts = arguments[0];
              cellSize = opts.cellSize;
              margin = opts.margin;
              alt = opts.alt;
              title = opts.title;
            }
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            alt = typeof alt === "string" ? { text: alt } : alt || {};
            alt.text = alt.text || null;
            alt.id = alt.text ? alt.id || "qrcode-description" : null;
            title = typeof title === "string" ? { text: title } : title || {};
            title.text = title.text || null;
            title.id = title.text ? title.id || "qrcode-title" : null;
            var size = _this.getModuleCount() * cellSize + margin * 2;
            var c, mc, r, mr, qrSvg = "", rect;
            rect = "l" + cellSize + ",0 0," + cellSize + " -" + cellSize + ",0 0,-" + cellSize + "z ";
            qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
            qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : "";
            qrSvg += ' viewBox="0 0 ' + size + " " + size + '" ';
            qrSvg += ' preserveAspectRatio="xMinYMin meet"';
            qrSvg += title.text || alt.text ? ' role="img" aria-labelledby="' + escapeXml([title.id, alt.id].join(" ").trim()) + '"' : "";
            qrSvg += ">";
            qrSvg += title.text ? '<title id="' + escapeXml(title.id) + '">' + escapeXml(title.text) + "</title>" : "";
            qrSvg += alt.text ? '<description id="' + escapeXml(alt.id) + '">' + escapeXml(alt.text) + "</description>" : "";
            qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
            qrSvg += '<path d="';
            for (r = 0; r < _this.getModuleCount(); r += 1) {
              mr = r * cellSize + margin;
              for (c = 0; c < _this.getModuleCount(); c += 1) {
                if (_this.isDark(r, c)) {
                  mc = c * cellSize + margin;
                  qrSvg += "M" + mc + "," + mr + rect;
                }
              }
            }
            qrSvg += '" stroke="transparent" fill="black"/>';
            qrSvg += "</svg>";
            return qrSvg;
          };
          _this.createDataURL = function(cellSize, margin) {
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            var size = _this.getModuleCount() * cellSize + margin * 2;
            var min = margin;
            var max = size - margin;
            return createDataURL(size, size, function(x, y) {
              if (min <= x && x < max && min <= y && y < max) {
                var c = Math.floor((x - min) / cellSize);
                var r = Math.floor((y - min) / cellSize);
                return _this.isDark(r, c) ? 0 : 1;
              } else {
                return 1;
              }
            });
          };
          _this.createImgTag = function(cellSize, margin, alt) {
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            var size = _this.getModuleCount() * cellSize + margin * 2;
            var img = "";
            img += "<img";
            img += ' src="';
            img += _this.createDataURL(cellSize, margin);
            img += '"';
            img += ' width="';
            img += size;
            img += '"';
            img += ' height="';
            img += size;
            img += '"';
            if (alt) {
              img += ' alt="';
              img += escapeXml(alt);
              img += '"';
            }
            img += "/>";
            return img;
          };
          var escapeXml = function(s) {
            var escaped = "";
            for (var i = 0; i < s.length; i += 1) {
              var c = s.charAt(i);
              switch (c) {
                case "<":
                  escaped += "&lt;";
                  break;
                case ">":
                  escaped += "&gt;";
                  break;
                case "&":
                  escaped += "&amp;";
                  break;
                case '"':
                  escaped += "&quot;";
                  break;
                default:
                  escaped += c;
                  break;
              }
            }
            return escaped;
          };
          var _createHalfASCII = function(margin) {
            var cellSize = 1;
            margin = typeof margin == "undefined" ? cellSize * 2 : margin;
            var size = _this.getModuleCount() * cellSize + margin * 2;
            var min = margin;
            var max = size - margin;
            var y, x, r1, r2, p;
            var blocks = {
              "\u2588\u2588": "\u2588",
              "\u2588 ": "\u2580",
              " \u2588": "\u2584",
              "  ": " "
            };
            var blocksLastLineNoMargin = {
              "\u2588\u2588": "\u2580",
              "\u2588 ": "\u2580",
              " \u2588": " ",
              "  ": " "
            };
            var ascii = "";
            for (y = 0; y < size; y += 2) {
              r1 = Math.floor((y - min) / cellSize);
              r2 = Math.floor((y + 1 - min) / cellSize);
              for (x = 0; x < size; x += 1) {
                p = "\u2588";
                if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
                  p = " ";
                }
                if (min <= x && x < max && min <= y + 1 && y + 1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
                  p += " ";
                } else {
                  p += "\u2588";
                }
                ascii += margin < 1 && y + 1 >= max ? blocksLastLineNoMargin[p] : blocks[p];
              }
              ascii += "\n";
            }
            if (size % 2 && margin > 0) {
              return ascii.substring(0, ascii.length - size - 1) + Array(size + 1).join("\u2580");
            }
            return ascii.substring(0, ascii.length - 1);
          };
          _this.createASCII = function(cellSize, margin) {
            cellSize = cellSize || 1;
            if (cellSize < 2) {
              return _createHalfASCII(margin);
            }
            cellSize -= 1;
            margin = typeof margin == "undefined" ? cellSize * 2 : margin;
            var size = _this.getModuleCount() * cellSize + margin * 2;
            var min = margin;
            var max = size - margin;
            var y, x, r, p;
            var white = Array(cellSize + 1).join("\u2588\u2588");
            var black = Array(cellSize + 1).join("  ");
            var ascii = "";
            var line = "";
            for (y = 0; y < size; y += 1) {
              r = Math.floor((y - min) / cellSize);
              line = "";
              for (x = 0; x < size; x += 1) {
                p = 1;
                if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
                  p = 0;
                }
                line += p ? white : black;
              }
              for (r = 0; r < cellSize; r += 1) {
                ascii += line + "\n";
              }
            }
            return ascii.substring(0, ascii.length - 1);
          };
          _this.renderTo2dContext = function(context, cellSize) {
            cellSize = cellSize || 2;
            var length = _this.getModuleCount();
            for (var row = 0; row < length; row++) {
              for (var col = 0; col < length; col++) {
                context.fillStyle = _this.isDark(row, col) ? "black" : "white";
                context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
              }
            }
          };
          return _this;
        };
        qrcode3.stringToBytesFuncs = {
          "default": function(s) {
            var bytes = [];
            for (var i = 0; i < s.length; i += 1) {
              var c = s.charCodeAt(i);
              bytes.push(c & 255);
            }
            return bytes;
          }
        };
        qrcode3.stringToBytes = qrcode3.stringToBytesFuncs["default"];
        qrcode3.createStringToBytes = function(unicodeData, numChars) {
          var unicodeMap = (function() {
            var bin = base64DecodeInputStream(unicodeData);
            var read = function() {
              var b = bin.read();
              if (b == -1) throw "eof";
              return b;
            };
            var count = 0;
            var unicodeMap2 = {};
            while (true) {
              var b0 = bin.read();
              if (b0 == -1) break;
              var b1 = read();
              var b2 = read();
              var b3 = read();
              var k = String.fromCharCode(b0 << 8 | b1);
              var v = b2 << 8 | b3;
              unicodeMap2[k] = v;
              count += 1;
            }
            if (count != numChars) {
              throw count + " != " + numChars;
            }
            return unicodeMap2;
          })();
          var unknownChar = "?".charCodeAt(0);
          return function(s) {
            var bytes = [];
            for (var i = 0; i < s.length; i += 1) {
              var c = s.charCodeAt(i);
              if (c < 128) {
                bytes.push(c);
              } else {
                var b = unicodeMap[s.charAt(i)];
                if (typeof b == "number") {
                  if ((b & 255) == b) {
                    bytes.push(b);
                  } else {
                    bytes.push(b >>> 8);
                    bytes.push(b & 255);
                  }
                } else {
                  bytes.push(unknownChar);
                }
              }
            }
            return bytes;
          };
        };
        var QRMode = {
          MODE_NUMBER: 1 << 0,
          MODE_ALPHA_NUM: 1 << 1,
          MODE_8BIT_BYTE: 1 << 2,
          MODE_KANJI: 1 << 3
        };
        var QRErrorCorrectionLevel = {
          L: 1,
          M: 0,
          Q: 3,
          H: 2
        };
        var QRMaskPattern = {
          PATTERN000: 0,
          PATTERN001: 1,
          PATTERN010: 2,
          PATTERN011: 3,
          PATTERN100: 4,
          PATTERN101: 5,
          PATTERN110: 6,
          PATTERN111: 7
        };
        var QRUtil = (function() {
          var PATTERN_POSITION_TABLE = [
            [],
            [6, 18],
            [6, 22],
            [6, 26],
            [6, 30],
            [6, 34],
            [6, 22, 38],
            [6, 24, 42],
            [6, 26, 46],
            [6, 28, 50],
            [6, 30, 54],
            [6, 32, 58],
            [6, 34, 62],
            [6, 26, 46, 66],
            [6, 26, 48, 70],
            [6, 26, 50, 74],
            [6, 30, 54, 78],
            [6, 30, 56, 82],
            [6, 30, 58, 86],
            [6, 34, 62, 90],
            [6, 28, 50, 72, 94],
            [6, 26, 50, 74, 98],
            [6, 30, 54, 78, 102],
            [6, 28, 54, 80, 106],
            [6, 32, 58, 84, 110],
            [6, 30, 58, 86, 114],
            [6, 34, 62, 90, 118],
            [6, 26, 50, 74, 98, 122],
            [6, 30, 54, 78, 102, 126],
            [6, 26, 52, 78, 104, 130],
            [6, 30, 56, 82, 108, 134],
            [6, 34, 60, 86, 112, 138],
            [6, 30, 58, 86, 114, 142],
            [6, 34, 62, 90, 118, 146],
            [6, 30, 54, 78, 102, 126, 150],
            [6, 24, 50, 76, 102, 128, 154],
            [6, 28, 54, 80, 106, 132, 158],
            [6, 32, 58, 84, 110, 136, 162],
            [6, 26, 54, 82, 110, 138, 166],
            [6, 30, 58, 86, 114, 142, 170]
          ];
          var G15 = 1 << 10 | 1 << 8 | 1 << 5 | 1 << 4 | 1 << 2 | 1 << 1 | 1 << 0;
          var G18 = 1 << 12 | 1 << 11 | 1 << 10 | 1 << 9 | 1 << 8 | 1 << 5 | 1 << 2 | 1 << 0;
          var G15_MASK = 1 << 14 | 1 << 12 | 1 << 10 | 1 << 4 | 1 << 1;
          var _this = {};
          var getBCHDigit = function(data) {
            var digit = 0;
            while (data != 0) {
              digit += 1;
              data >>>= 1;
            }
            return digit;
          };
          _this.getBCHTypeInfo = function(data) {
            var d = data << 10;
            while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
              d ^= G15 << getBCHDigit(d) - getBCHDigit(G15);
            }
            return (data << 10 | d) ^ G15_MASK;
          };
          _this.getBCHTypeNumber = function(data) {
            var d = data << 12;
            while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
              d ^= G18 << getBCHDigit(d) - getBCHDigit(G18);
            }
            return data << 12 | d;
          };
          _this.getPatternPosition = function(typeNumber) {
            return PATTERN_POSITION_TABLE[typeNumber - 1];
          };
          _this.getMaskFunction = function(maskPattern) {
            switch (maskPattern) {
              case QRMaskPattern.PATTERN000:
                return function(i, j) {
                  return (i + j) % 2 == 0;
                };
              case QRMaskPattern.PATTERN001:
                return function(i, j) {
                  return i % 2 == 0;
                };
              case QRMaskPattern.PATTERN010:
                return function(i, j) {
                  return j % 3 == 0;
                };
              case QRMaskPattern.PATTERN011:
                return function(i, j) {
                  return (i + j) % 3 == 0;
                };
              case QRMaskPattern.PATTERN100:
                return function(i, j) {
                  return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 == 0;
                };
              case QRMaskPattern.PATTERN101:
                return function(i, j) {
                  return i * j % 2 + i * j % 3 == 0;
                };
              case QRMaskPattern.PATTERN110:
                return function(i, j) {
                  return (i * j % 2 + i * j % 3) % 2 == 0;
                };
              case QRMaskPattern.PATTERN111:
                return function(i, j) {
                  return (i * j % 3 + (i + j) % 2) % 2 == 0;
                };
              default:
                throw "bad maskPattern:" + maskPattern;
            }
          };
          _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
            var a = qrPolynomial([1], 0);
            for (var i = 0; i < errorCorrectLength; i += 1) {
              a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0));
            }
            return a;
          };
          _this.getLengthInBits = function(mode, type) {
            if (1 <= type && type < 10) {
              switch (mode) {
                case QRMode.MODE_NUMBER:
                  return 10;
                case QRMode.MODE_ALPHA_NUM:
                  return 9;
                case QRMode.MODE_8BIT_BYTE:
                  return 8;
                case QRMode.MODE_KANJI:
                  return 8;
                default:
                  throw "mode:" + mode;
              }
            } else if (type < 27) {
              switch (mode) {
                case QRMode.MODE_NUMBER:
                  return 12;
                case QRMode.MODE_ALPHA_NUM:
                  return 11;
                case QRMode.MODE_8BIT_BYTE:
                  return 16;
                case QRMode.MODE_KANJI:
                  return 10;
                default:
                  throw "mode:" + mode;
              }
            } else if (type < 41) {
              switch (mode) {
                case QRMode.MODE_NUMBER:
                  return 14;
                case QRMode.MODE_ALPHA_NUM:
                  return 13;
                case QRMode.MODE_8BIT_BYTE:
                  return 16;
                case QRMode.MODE_KANJI:
                  return 12;
                default:
                  throw "mode:" + mode;
              }
            } else {
              throw "type:" + type;
            }
          };
          _this.getLostPoint = function(qrcode4) {
            var moduleCount = qrcode4.getModuleCount();
            var lostPoint = 0;
            for (var row = 0; row < moduleCount; row += 1) {
              for (var col = 0; col < moduleCount; col += 1) {
                var sameCount = 0;
                var dark = qrcode4.isDark(row, col);
                for (var r = -1; r <= 1; r += 1) {
                  if (row + r < 0 || moduleCount <= row + r) {
                    continue;
                  }
                  for (var c = -1; c <= 1; c += 1) {
                    if (col + c < 0 || moduleCount <= col + c) {
                      continue;
                    }
                    if (r == 0 && c == 0) {
                      continue;
                    }
                    if (dark == qrcode4.isDark(row + r, col + c)) {
                      sameCount += 1;
                    }
                  }
                }
                if (sameCount > 5) {
                  lostPoint += 3 + sameCount - 5;
                }
              }
            }
            ;
            for (var row = 0; row < moduleCount - 1; row += 1) {
              for (var col = 0; col < moduleCount - 1; col += 1) {
                var count = 0;
                if (qrcode4.isDark(row, col)) count += 1;
                if (qrcode4.isDark(row + 1, col)) count += 1;
                if (qrcode4.isDark(row, col + 1)) count += 1;
                if (qrcode4.isDark(row + 1, col + 1)) count += 1;
                if (count == 0 || count == 4) {
                  lostPoint += 3;
                }
              }
            }
            for (var row = 0; row < moduleCount; row += 1) {
              for (var col = 0; col < moduleCount - 6; col += 1) {
                if (qrcode4.isDark(row, col) && !qrcode4.isDark(row, col + 1) && qrcode4.isDark(row, col + 2) && qrcode4.isDark(row, col + 3) && qrcode4.isDark(row, col + 4) && !qrcode4.isDark(row, col + 5) && qrcode4.isDark(row, col + 6)) {
                  lostPoint += 40;
                }
              }
            }
            for (var col = 0; col < moduleCount; col += 1) {
              for (var row = 0; row < moduleCount - 6; row += 1) {
                if (qrcode4.isDark(row, col) && !qrcode4.isDark(row + 1, col) && qrcode4.isDark(row + 2, col) && qrcode4.isDark(row + 3, col) && qrcode4.isDark(row + 4, col) && !qrcode4.isDark(row + 5, col) && qrcode4.isDark(row + 6, col)) {
                  lostPoint += 40;
                }
              }
            }
            var darkCount = 0;
            for (var col = 0; col < moduleCount; col += 1) {
              for (var row = 0; row < moduleCount; row += 1) {
                if (qrcode4.isDark(row, col)) {
                  darkCount += 1;
                }
              }
            }
            var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
            lostPoint += ratio * 10;
            return lostPoint;
          };
          return _this;
        })();
        var QRMath = (function() {
          var EXP_TABLE = new Array(256);
          var LOG_TABLE = new Array(256);
          for (var i = 0; i < 8; i += 1) {
            EXP_TABLE[i] = 1 << i;
          }
          for (var i = 8; i < 256; i += 1) {
            EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8];
          }
          for (var i = 0; i < 255; i += 1) {
            LOG_TABLE[EXP_TABLE[i]] = i;
          }
          var _this = {};
          _this.glog = function(n) {
            if (n < 1) {
              throw "glog(" + n + ")";
            }
            return LOG_TABLE[n];
          };
          _this.gexp = function(n) {
            while (n < 0) {
              n += 255;
            }
            while (n >= 256) {
              n -= 255;
            }
            return EXP_TABLE[n];
          };
          return _this;
        })();
        function qrPolynomial(num, shift) {
          if (typeof num.length == "undefined") {
            throw num.length + "/" + shift;
          }
          var _num = (function() {
            var offset = 0;
            while (offset < num.length && num[offset] == 0) {
              offset += 1;
            }
            var _num2 = new Array(num.length - offset + shift);
            for (var i = 0; i < num.length - offset; i += 1) {
              _num2[i] = num[i + offset];
            }
            return _num2;
          })();
          var _this = {};
          _this.getAt = function(index) {
            return _num[index];
          };
          _this.getLength = function() {
            return _num.length;
          };
          _this.multiply = function(e) {
            var num2 = new Array(_this.getLength() + e.getLength() - 1);
            for (var i = 0; i < _this.getLength(); i += 1) {
              for (var j = 0; j < e.getLength(); j += 1) {
                num2[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i)) + QRMath.glog(e.getAt(j)));
              }
            }
            return qrPolynomial(num2, 0);
          };
          _this.mod = function(e) {
            if (_this.getLength() - e.getLength() < 0) {
              return _this;
            }
            var ratio = QRMath.glog(_this.getAt(0)) - QRMath.glog(e.getAt(0));
            var num2 = new Array(_this.getLength());
            for (var i = 0; i < _this.getLength(); i += 1) {
              num2[i] = _this.getAt(i);
            }
            for (var i = 0; i < e.getLength(); i += 1) {
              num2[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i)) + ratio);
            }
            return qrPolynomial(num2, 0).mod(e);
          };
          return _this;
        }
        ;
        var QRRSBlock = (function() {
          var RS_BLOCK_TABLE = [
            // L
            // M
            // Q
            // H
            // 1
            [1, 26, 19],
            [1, 26, 16],
            [1, 26, 13],
            [1, 26, 9],
            // 2
            [1, 44, 34],
            [1, 44, 28],
            [1, 44, 22],
            [1, 44, 16],
            // 3
            [1, 70, 55],
            [1, 70, 44],
            [2, 35, 17],
            [2, 35, 13],
            // 4
            [1, 100, 80],
            [2, 50, 32],
            [2, 50, 24],
            [4, 25, 9],
            // 5
            [1, 134, 108],
            [2, 67, 43],
            [2, 33, 15, 2, 34, 16],
            [2, 33, 11, 2, 34, 12],
            // 6
            [2, 86, 68],
            [4, 43, 27],
            [4, 43, 19],
            [4, 43, 15],
            // 7
            [2, 98, 78],
            [4, 49, 31],
            [2, 32, 14, 4, 33, 15],
            [4, 39, 13, 1, 40, 14],
            // 8
            [2, 121, 97],
            [2, 60, 38, 2, 61, 39],
            [4, 40, 18, 2, 41, 19],
            [4, 40, 14, 2, 41, 15],
            // 9
            [2, 146, 116],
            [3, 58, 36, 2, 59, 37],
            [4, 36, 16, 4, 37, 17],
            [4, 36, 12, 4, 37, 13],
            // 10
            [2, 86, 68, 2, 87, 69],
            [4, 69, 43, 1, 70, 44],
            [6, 43, 19, 2, 44, 20],
            [6, 43, 15, 2, 44, 16],
            // 11
            [4, 101, 81],
            [1, 80, 50, 4, 81, 51],
            [4, 50, 22, 4, 51, 23],
            [3, 36, 12, 8, 37, 13],
            // 12
            [2, 116, 92, 2, 117, 93],
            [6, 58, 36, 2, 59, 37],
            [4, 46, 20, 6, 47, 21],
            [7, 42, 14, 4, 43, 15],
            // 13
            [4, 133, 107],
            [8, 59, 37, 1, 60, 38],
            [8, 44, 20, 4, 45, 21],
            [12, 33, 11, 4, 34, 12],
            // 14
            [3, 145, 115, 1, 146, 116],
            [4, 64, 40, 5, 65, 41],
            [11, 36, 16, 5, 37, 17],
            [11, 36, 12, 5, 37, 13],
            // 15
            [5, 109, 87, 1, 110, 88],
            [5, 65, 41, 5, 66, 42],
            [5, 54, 24, 7, 55, 25],
            [11, 36, 12, 7, 37, 13],
            // 16
            [5, 122, 98, 1, 123, 99],
            [7, 73, 45, 3, 74, 46],
            [15, 43, 19, 2, 44, 20],
            [3, 45, 15, 13, 46, 16],
            // 17
            [1, 135, 107, 5, 136, 108],
            [10, 74, 46, 1, 75, 47],
            [1, 50, 22, 15, 51, 23],
            [2, 42, 14, 17, 43, 15],
            // 18
            [5, 150, 120, 1, 151, 121],
            [9, 69, 43, 4, 70, 44],
            [17, 50, 22, 1, 51, 23],
            [2, 42, 14, 19, 43, 15],
            // 19
            [3, 141, 113, 4, 142, 114],
            [3, 70, 44, 11, 71, 45],
            [17, 47, 21, 4, 48, 22],
            [9, 39, 13, 16, 40, 14],
            // 20
            [3, 135, 107, 5, 136, 108],
            [3, 67, 41, 13, 68, 42],
            [15, 54, 24, 5, 55, 25],
            [15, 43, 15, 10, 44, 16],
            // 21
            [4, 144, 116, 4, 145, 117],
            [17, 68, 42],
            [17, 50, 22, 6, 51, 23],
            [19, 46, 16, 6, 47, 17],
            // 22
            [2, 139, 111, 7, 140, 112],
            [17, 74, 46],
            [7, 54, 24, 16, 55, 25],
            [34, 37, 13],
            // 23
            [4, 151, 121, 5, 152, 122],
            [4, 75, 47, 14, 76, 48],
            [11, 54, 24, 14, 55, 25],
            [16, 45, 15, 14, 46, 16],
            // 24
            [6, 147, 117, 4, 148, 118],
            [6, 73, 45, 14, 74, 46],
            [11, 54, 24, 16, 55, 25],
            [30, 46, 16, 2, 47, 17],
            // 25
            [8, 132, 106, 4, 133, 107],
            [8, 75, 47, 13, 76, 48],
            [7, 54, 24, 22, 55, 25],
            [22, 45, 15, 13, 46, 16],
            // 26
            [10, 142, 114, 2, 143, 115],
            [19, 74, 46, 4, 75, 47],
            [28, 50, 22, 6, 51, 23],
            [33, 46, 16, 4, 47, 17],
            // 27
            [8, 152, 122, 4, 153, 123],
            [22, 73, 45, 3, 74, 46],
            [8, 53, 23, 26, 54, 24],
            [12, 45, 15, 28, 46, 16],
            // 28
            [3, 147, 117, 10, 148, 118],
            [3, 73, 45, 23, 74, 46],
            [4, 54, 24, 31, 55, 25],
            [11, 45, 15, 31, 46, 16],
            // 29
            [7, 146, 116, 7, 147, 117],
            [21, 73, 45, 7, 74, 46],
            [1, 53, 23, 37, 54, 24],
            [19, 45, 15, 26, 46, 16],
            // 30
            [5, 145, 115, 10, 146, 116],
            [19, 75, 47, 10, 76, 48],
            [15, 54, 24, 25, 55, 25],
            [23, 45, 15, 25, 46, 16],
            // 31
            [13, 145, 115, 3, 146, 116],
            [2, 74, 46, 29, 75, 47],
            [42, 54, 24, 1, 55, 25],
            [23, 45, 15, 28, 46, 16],
            // 32
            [17, 145, 115],
            [10, 74, 46, 23, 75, 47],
            [10, 54, 24, 35, 55, 25],
            [19, 45, 15, 35, 46, 16],
            // 33
            [17, 145, 115, 1, 146, 116],
            [14, 74, 46, 21, 75, 47],
            [29, 54, 24, 19, 55, 25],
            [11, 45, 15, 46, 46, 16],
            // 34
            [13, 145, 115, 6, 146, 116],
            [14, 74, 46, 23, 75, 47],
            [44, 54, 24, 7, 55, 25],
            [59, 46, 16, 1, 47, 17],
            // 35
            [12, 151, 121, 7, 152, 122],
            [12, 75, 47, 26, 76, 48],
            [39, 54, 24, 14, 55, 25],
            [22, 45, 15, 41, 46, 16],
            // 36
            [6, 151, 121, 14, 152, 122],
            [6, 75, 47, 34, 76, 48],
            [46, 54, 24, 10, 55, 25],
            [2, 45, 15, 64, 46, 16],
            // 37
            [17, 152, 122, 4, 153, 123],
            [29, 74, 46, 14, 75, 47],
            [49, 54, 24, 10, 55, 25],
            [24, 45, 15, 46, 46, 16],
            // 38
            [4, 152, 122, 18, 153, 123],
            [13, 74, 46, 32, 75, 47],
            [48, 54, 24, 14, 55, 25],
            [42, 45, 15, 32, 46, 16],
            // 39
            [20, 147, 117, 4, 148, 118],
            [40, 75, 47, 7, 76, 48],
            [43, 54, 24, 22, 55, 25],
            [10, 45, 15, 67, 46, 16],
            // 40
            [19, 148, 118, 6, 149, 119],
            [18, 75, 47, 31, 76, 48],
            [34, 54, 24, 34, 55, 25],
            [20, 45, 15, 61, 46, 16]
          ];
          var qrRSBlock = function(totalCount, dataCount) {
            var _this2 = {};
            _this2.totalCount = totalCount;
            _this2.dataCount = dataCount;
            return _this2;
          };
          var _this = {};
          var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {
            switch (errorCorrectionLevel) {
              case QRErrorCorrectionLevel.L:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
              case QRErrorCorrectionLevel.M:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
              case QRErrorCorrectionLevel.Q:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
              case QRErrorCorrectionLevel.H:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
              default:
                return void 0;
            }
          };
          _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {
            var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);
            if (typeof rsBlock == "undefined") {
              throw "bad rs block @ typeNumber:" + typeNumber + "/errorCorrectionLevel:" + errorCorrectionLevel;
            }
            var length = rsBlock.length / 3;
            var list = [];
            for (var i = 0; i < length; i += 1) {
              var count = rsBlock[i * 3 + 0];
              var totalCount = rsBlock[i * 3 + 1];
              var dataCount = rsBlock[i * 3 + 2];
              for (var j = 0; j < count; j += 1) {
                list.push(qrRSBlock(totalCount, dataCount));
              }
            }
            return list;
          };
          return _this;
        })();
        var qrBitBuffer = function() {
          var _buffer = [];
          var _length = 0;
          var _this = {};
          _this.getBuffer = function() {
            return _buffer;
          };
          _this.getAt = function(index) {
            var bufIndex = Math.floor(index / 8);
            return (_buffer[bufIndex] >>> 7 - index % 8 & 1) == 1;
          };
          _this.put = function(num, length) {
            for (var i = 0; i < length; i += 1) {
              _this.putBit((num >>> length - i - 1 & 1) == 1);
            }
          };
          _this.getLengthInBits = function() {
            return _length;
          };
          _this.putBit = function(bit) {
            var bufIndex = Math.floor(_length / 8);
            if (_buffer.length <= bufIndex) {
              _buffer.push(0);
            }
            if (bit) {
              _buffer[bufIndex] |= 128 >>> _length % 8;
            }
            _length += 1;
          };
          return _this;
        };
        var qrNumber = function(data) {
          var _mode = QRMode.MODE_NUMBER;
          var _data = data;
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return _data.length;
          };
          _this.write = function(buffer) {
            var data2 = _data;
            var i = 0;
            while (i + 2 < data2.length) {
              buffer.put(strToNum(data2.substring(i, i + 3)), 10);
              i += 3;
            }
            if (i < data2.length) {
              if (data2.length - i == 1) {
                buffer.put(strToNum(data2.substring(i, i + 1)), 4);
              } else if (data2.length - i == 2) {
                buffer.put(strToNum(data2.substring(i, i + 2)), 7);
              }
            }
          };
          var strToNum = function(s) {
            var num = 0;
            for (var i = 0; i < s.length; i += 1) {
              num = num * 10 + chatToNum(s.charAt(i));
            }
            return num;
          };
          var chatToNum = function(c) {
            if ("0" <= c && c <= "9") {
              return c.charCodeAt(0) - "0".charCodeAt(0);
            }
            throw "illegal char :" + c;
          };
          return _this;
        };
        var qrAlphaNum = function(data) {
          var _mode = QRMode.MODE_ALPHA_NUM;
          var _data = data;
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return _data.length;
          };
          _this.write = function(buffer) {
            var s = _data;
            var i = 0;
            while (i + 1 < s.length) {
              buffer.put(
                getCode(s.charAt(i)) * 45 + getCode(s.charAt(i + 1)),
                11
              );
              i += 2;
            }
            if (i < s.length) {
              buffer.put(getCode(s.charAt(i)), 6);
            }
          };
          var getCode = function(c) {
            if ("0" <= c && c <= "9") {
              return c.charCodeAt(0) - "0".charCodeAt(0);
            } else if ("A" <= c && c <= "Z") {
              return c.charCodeAt(0) - "A".charCodeAt(0) + 10;
            } else {
              switch (c) {
                case " ":
                  return 36;
                case "$":
                  return 37;
                case "%":
                  return 38;
                case "*":
                  return 39;
                case "+":
                  return 40;
                case "-":
                  return 41;
                case ".":
                  return 42;
                case "/":
                  return 43;
                case ":":
                  return 44;
                default:
                  throw "illegal char :" + c;
              }
            }
          };
          return _this;
        };
        var qr8BitByte = function(data) {
          var _mode = QRMode.MODE_8BIT_BYTE;
          var _data = data;
          var _bytes = qrcode3.stringToBytes(data);
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return _bytes.length;
          };
          _this.write = function(buffer) {
            for (var i = 0; i < _bytes.length; i += 1) {
              buffer.put(_bytes[i], 8);
            }
          };
          return _this;
        };
        var qrKanji = function(data) {
          var _mode = QRMode.MODE_KANJI;
          var _data = data;
          var stringToBytes = qrcode3.stringToBytesFuncs["SJIS"];
          if (!stringToBytes) {
            throw "sjis not supported.";
          }
          !(function(c, code) {
            var test = stringToBytes(c);
            if (test.length != 2 || (test[0] << 8 | test[1]) != code) {
              throw "sjis not supported.";
            }
          })("\u53CB", 38726);
          var _bytes = stringToBytes(data);
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return ~~(_bytes.length / 2);
          };
          _this.write = function(buffer) {
            var data2 = _bytes;
            var i = 0;
            while (i + 1 < data2.length) {
              var c = (255 & data2[i]) << 8 | 255 & data2[i + 1];
              if (33088 <= c && c <= 40956) {
                c -= 33088;
              } else if (57408 <= c && c <= 60351) {
                c -= 49472;
              } else {
                throw "illegal char at " + (i + 1) + "/" + c;
              }
              c = (c >>> 8 & 255) * 192 + (c & 255);
              buffer.put(c, 13);
              i += 2;
            }
            if (i < data2.length) {
              throw "illegal char at " + (i + 1);
            }
          };
          return _this;
        };
        var byteArrayOutputStream = function() {
          var _bytes = [];
          var _this = {};
          _this.writeByte = function(b) {
            _bytes.push(b & 255);
          };
          _this.writeShort = function(i) {
            _this.writeByte(i);
            _this.writeByte(i >>> 8);
          };
          _this.writeBytes = function(b, off, len) {
            off = off || 0;
            len = len || b.length;
            for (var i = 0; i < len; i += 1) {
              _this.writeByte(b[i + off]);
            }
          };
          _this.writeString = function(s) {
            for (var i = 0; i < s.length; i += 1) {
              _this.writeByte(s.charCodeAt(i));
            }
          };
          _this.toByteArray = function() {
            return _bytes;
          };
          _this.toString = function() {
            var s = "";
            s += "[";
            for (var i = 0; i < _bytes.length; i += 1) {
              if (i > 0) {
                s += ",";
              }
              s += _bytes[i];
            }
            s += "]";
            return s;
          };
          return _this;
        };
        var base64EncodeOutputStream = function() {
          var _buffer = 0;
          var _buflen = 0;
          var _length = 0;
          var _base64 = "";
          var _this = {};
          var writeEncoded = function(b) {
            _base64 += String.fromCharCode(encode(b & 63));
          };
          var encode = function(n) {
            if (n < 0) {
            } else if (n < 26) {
              return 65 + n;
            } else if (n < 52) {
              return 97 + (n - 26);
            } else if (n < 62) {
              return 48 + (n - 52);
            } else if (n == 62) {
              return 43;
            } else if (n == 63) {
              return 47;
            }
            throw "n:" + n;
          };
          _this.writeByte = function(n) {
            _buffer = _buffer << 8 | n & 255;
            _buflen += 8;
            _length += 1;
            while (_buflen >= 6) {
              writeEncoded(_buffer >>> _buflen - 6);
              _buflen -= 6;
            }
          };
          _this.flush = function() {
            if (_buflen > 0) {
              writeEncoded(_buffer << 6 - _buflen);
              _buffer = 0;
              _buflen = 0;
            }
            if (_length % 3 != 0) {
              var padlen = 3 - _length % 3;
              for (var i = 0; i < padlen; i += 1) {
                _base64 += "=";
              }
            }
          };
          _this.toString = function() {
            return _base64;
          };
          return _this;
        };
        var base64DecodeInputStream = function(str) {
          var _str = str;
          var _pos = 0;
          var _buffer = 0;
          var _buflen = 0;
          var _this = {};
          _this.read = function() {
            while (_buflen < 8) {
              if (_pos >= _str.length) {
                if (_buflen == 0) {
                  return -1;
                }
                throw "unexpected end of file./" + _buflen;
              }
              var c = _str.charAt(_pos);
              _pos += 1;
              if (c == "=") {
                _buflen = 0;
                return -1;
              } else if (c.match(/^\s$/)) {
                continue;
              }
              _buffer = _buffer << 6 | decode(c.charCodeAt(0));
              _buflen += 6;
            }
            var n = _buffer >>> _buflen - 8 & 255;
            _buflen -= 8;
            return n;
          };
          var decode = function(c) {
            if (65 <= c && c <= 90) {
              return c - 65;
            } else if (97 <= c && c <= 122) {
              return c - 97 + 26;
            } else if (48 <= c && c <= 57) {
              return c - 48 + 52;
            } else if (c == 43) {
              return 62;
            } else if (c == 47) {
              return 63;
            } else {
              throw "c:" + c;
            }
          };
          return _this;
        };
        var gifImage = function(width, height) {
          var _width = width;
          var _height = height;
          var _data = new Array(width * height);
          var _this = {};
          _this.setPixel = function(x, y, pixel) {
            _data[y * _width + x] = pixel;
          };
          _this.write = function(out) {
            out.writeString("GIF87a");
            out.writeShort(_width);
            out.writeShort(_height);
            out.writeByte(128);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(255);
            out.writeByte(255);
            out.writeByte(255);
            out.writeString(",");
            out.writeShort(0);
            out.writeShort(0);
            out.writeShort(_width);
            out.writeShort(_height);
            out.writeByte(0);
            var lzwMinCodeSize = 2;
            var raster = getLZWRaster(lzwMinCodeSize);
            out.writeByte(lzwMinCodeSize);
            var offset = 0;
            while (raster.length - offset > 255) {
              out.writeByte(255);
              out.writeBytes(raster, offset, 255);
              offset += 255;
            }
            out.writeByte(raster.length - offset);
            out.writeBytes(raster, offset, raster.length - offset);
            out.writeByte(0);
            out.writeString(";");
          };
          var bitOutputStream = function(out) {
            var _out = out;
            var _bitLength = 0;
            var _bitBuffer = 0;
            var _this2 = {};
            _this2.write = function(data, length) {
              if (data >>> length != 0) {
                throw "length over";
              }
              while (_bitLength + length >= 8) {
                _out.writeByte(255 & (data << _bitLength | _bitBuffer));
                length -= 8 - _bitLength;
                data >>>= 8 - _bitLength;
                _bitBuffer = 0;
                _bitLength = 0;
              }
              _bitBuffer = data << _bitLength | _bitBuffer;
              _bitLength = _bitLength + length;
            };
            _this2.flush = function() {
              if (_bitLength > 0) {
                _out.writeByte(_bitBuffer);
              }
            };
            return _this2;
          };
          var getLZWRaster = function(lzwMinCodeSize) {
            var clearCode = 1 << lzwMinCodeSize;
            var endCode = (1 << lzwMinCodeSize) + 1;
            var bitLength = lzwMinCodeSize + 1;
            var table = lzwTable();
            for (var i = 0; i < clearCode; i += 1) {
              table.add(String.fromCharCode(i));
            }
            table.add(String.fromCharCode(clearCode));
            table.add(String.fromCharCode(endCode));
            var byteOut = byteArrayOutputStream();
            var bitOut = bitOutputStream(byteOut);
            bitOut.write(clearCode, bitLength);
            var dataIndex = 0;
            var s = String.fromCharCode(_data[dataIndex]);
            dataIndex += 1;
            while (dataIndex < _data.length) {
              var c = String.fromCharCode(_data[dataIndex]);
              dataIndex += 1;
              if (table.contains(s + c)) {
                s = s + c;
              } else {
                bitOut.write(table.indexOf(s), bitLength);
                if (table.size() < 4095) {
                  if (table.size() == 1 << bitLength) {
                    bitLength += 1;
                  }
                  table.add(s + c);
                }
                s = c;
              }
            }
            bitOut.write(table.indexOf(s), bitLength);
            bitOut.write(endCode, bitLength);
            bitOut.flush();
            return byteOut.toByteArray();
          };
          var lzwTable = function() {
            var _map = {};
            var _size = 0;
            var _this2 = {};
            _this2.add = function(key2) {
              if (_this2.contains(key2)) {
                throw "dup key:" + key2;
              }
              _map[key2] = _size;
              _size += 1;
            };
            _this2.size = function() {
              return _size;
            };
            _this2.indexOf = function(key2) {
              return _map[key2];
            };
            _this2.contains = function(key2) {
              return typeof _map[key2] != "undefined";
            };
            return _this2;
          };
          return _this;
        };
        var createDataURL = function(width, height, getPixel) {
          var gif = gifImage(width, height);
          for (var y = 0; y < height; y += 1) {
            for (var x = 0; x < width; x += 1) {
              gif.setPixel(x, y, getPixel(x, y));
            }
          }
          var b = byteArrayOutputStream();
          gif.write(b);
          var base64 = base64EncodeOutputStream();
          var bytes = b.toByteArray();
          for (var i = 0; i < bytes.length; i += 1) {
            base64.writeByte(bytes[i]);
          }
          base64.flush();
          return "data:image/gif;base64," + base64;
        };
        return qrcode3;
      })();
      !(function() {
        qrcode2.stringToBytesFuncs["UTF-8"] = function(s) {
          function toUTF8Array(str) {
            var utf8 = [];
            for (var i = 0; i < str.length; i++) {
              var charcode = str.charCodeAt(i);
              if (charcode < 128) utf8.push(charcode);
              else if (charcode < 2048) {
                utf8.push(
                  192 | charcode >> 6,
                  128 | charcode & 63
                );
              } else if (charcode < 55296 || charcode >= 57344) {
                utf8.push(
                  224 | charcode >> 12,
                  128 | charcode >> 6 & 63,
                  128 | charcode & 63
                );
              } else {
                i++;
                charcode = 65536 + ((charcode & 1023) << 10 | str.charCodeAt(i) & 1023);
                utf8.push(
                  240 | charcode >> 18,
                  128 | charcode >> 12 & 63,
                  128 | charcode >> 6 & 63,
                  128 | charcode & 63
                );
              }
            }
            return utf8;
          }
          return toUTF8Array(s);
        };
      })();
      (function(factory) {
        if (typeof define === "function" && define.amd) {
          define([], factory);
        } else if (typeof exports === "object") {
          module.exports = factory();
        }
      })(function() {
        return qrcode2;
      });
    }
  });

  // src/runtime/logger.js
  var LEVELS = ["debug", "info", "warn", "error"];
  function createLogger({ sink = null, debug = false } = {}) {
    function write(level, event, details = {}) {
      if (!LEVELS.includes(level)) return;
      if (level === "debug" && !debug) return;
      const entry = { at: (/* @__PURE__ */ new Date()).toISOString(), level, event: String(event || "event"), details };
      if (typeof sink === "function") {
        sink(entry);
        return;
      }
      const method = level === "debug" ? "log" : level;
      if (typeof console !== "undefined" && typeof console[method] === "function") {
        console[method]("[Lampa Sync]", entry);
      }
    }
    return Object.freeze({
      debug: (event, details) => write("debug", event, details),
      info: (event, details) => write("info", event, details),
      warn: (event, details) => write("warn", event, details),
      error: (event, details) => write("error", event, details)
    });
  }

  // src/runtime/storage.js
  var MISSING = Object.freeze({ __lampaSyncMissing: true });
  var isMissing = (value) => value === MISSING || value === null || typeof value === "undefined";
  function parseStoredValue(raw) {
    if (raw === null || typeof raw === "undefined") return MISSING;
    if (raw === "true") return true;
    if (raw === "false") return false;
    if (raw === "null") return null;
    if (/^-?\d+$/.test(raw)) return Number.parseInt(raw, 10);
    if (raw[0] === "{" || raw[0] === "[") {
      try {
        return JSON.parse(raw);
      } catch {
      }
    }
    return raw;
  }
  function createStorageAdapter(nativeStorage, browserStorage = null) {
    if (!nativeStorage || typeof nativeStorage.get !== "function" || typeof nativeStorage.set !== "function") {
      throw new TypeError("Lampa.Storage.get and Lampa.Storage.set are required");
    }
    function get(key2, fallback = null) {
      if (browserStorage && typeof browserStorage.getItem === "function") {
        try {
          const raw = browserStorage.getItem(key2);
          if (raw !== null) {
            const value2 = parseStoredValue(raw);
            return value2 === MISSING ? fallback : value2;
          }
        } catch {
        }
      }
      const value = nativeStorage.get(key2, MISSING);
      return isMissing(value) ? fallback : value;
    }
    return {
      get,
      has(key2) {
        return !isMissing(get(key2, MISSING));
      },
      set(key2, value) {
        nativeStorage.set(key2, value);
        return value;
      },
      remove(key2) {
        if (browserStorage && typeof browserStorage.removeItem === "function") {
          try {
            nativeStorage.set(key2, null);
            browserStorage.removeItem(key2);
            return browserStorage.getItem(key2) === null;
          } catch {
            return false;
          }
        }
        if (typeof nativeStorage.removeKey === "function") {
          nativeStorage.removeKey(key2);
          return true;
        }
        return false;
      }
    };
  }

  // package.json
  var package_default = {
    name: "lampa-sync",
    version: "0.1.7-alpha.7",
    private: true,
    description: "Modular Lampa client with provider adapters and synchronization modules",
    type: "module",
    scripts: {
      build: "node scripts/build.mjs",
      test: "node --test tests/*.test.js",
      check: "npm test && node scripts/check-import-boundaries.mjs && npm run build && node --check dist/Lampa-Sync.js && node scripts/check-bundle.mjs",
      "release:alpha": "node scripts/release-alpha.mjs"
    },
    devDependencies: {
      esbuild: "^0.28.2"
    },
    dependencies: {
      "qrcode-generator": "^1.5.2"
    }
  };

  // src/version.js
  var LAMPA_SYNC_VERSION = package_default.version;

  // src/infrastructure/http-transport.js
  function parseRetryAfter(response) {
    var _a, _b;
    const header = (_b = (_a = response.headers) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a, "retry-after");
    if (!header) return null;
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1e3;
    const at = Date.parse(header);
    return Number.isFinite(at) && at > Date.now() ? at - Date.now() : null;
  }
  function readRateLimitHeaders(response) {
    var _a, _b, _c, _d;
    const limitHeader = (_b = (_a = response.headers) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a, "x-ratelimit-limit");
    const remainingHeader = (_d = (_c = response.headers) == null ? void 0 : _c.get) == null ? void 0 : _d.call(_c, "x-ratelimit-remaining");
    if (limitHeader === null || typeof limitHeader === "undefined" || remainingHeader === null || typeof remainingHeader === "undefined") return null;
    const limit = Number(limitHeader);
    const remaining = Number(remainingHeader);
    if (!Number.isSafeInteger(limit) || limit <= 0 || !Number.isSafeInteger(remaining) || remaining < 0 || remaining > limit) return null;
    return { limit, remaining };
  }
  async function readResponse(response, onRateLimit = null) {
    var _a, _b;
    const rateLimit = readRateLimitHeaders(response);
    const text = await response.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { message: text.slice(0, 300) };
      }
    }
    if (rateLimit && typeof onRateLimit === "function") {
      const snapshot = { ...rateLimit, observedAt: Date.now() };
      if (!response.ok && data.error === "user_limit_exceeded") {
        snapshot.retryAfterMs = parseRetryAfter(response);
      }
      try {
        onRateLimit(snapshot);
      } catch {
      }
    }
    if (!response.ok) {
      const error = new Error(String(data.message || data.error_description || data.error || "HTTP " + response.status).slice(0, 300));
      error.status = response.status;
      error.apiCode = data.error || data.code || "";
      error.retryAfterMs = parseRetryAfter(response);
      const reset = (_b = (_a = response.headers) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a, "x-ratelimit-reset");
      if (reset && Number.isFinite(Number(reset))) error.resetAt = Number(reset) * 1e3;
      throw error;
    }
    return data;
  }
  function createHttpTransport({
    baseUrl = "https://api.simkl.com",
    fetchImpl = globalThis.fetch,
    timeoutMs = 15e3,
    onRateLimit = null
  } = {}) {
    if (typeof fetchImpl !== "function") throw new TypeError("Fetch API is required");
    async function send(url, options) {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timeout = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const response = await fetchImpl(url, {
          ...options,
          signal: controller ? controller.signal : void 0
        });
        return await readResponse(response, onRateLimit);
      } finally {
        if (timeout !== null) clearTimeout(timeout);
      }
    }
    function apiRequest({ method, path, body = null, accessToken, clientId, appName = "lampa-sync", appVersion = LAMPA_SYNC_VERSION }) {
      if (!clientId) throw new Error("Simkl AUTH V2 Client ID is not configured");
      if (!accessToken) throw new Error("Simkl access token is unavailable");
      const url = new URL(String(path || ""), baseUrl.replace(/\/$/, "") + "/");
      url.searchParams.set("client_id", clientId);
      url.searchParams.set("app-name", appName);
      url.searchParams.set("app-version", appVersion);
      const headers = { Authorization: "Bearer " + accessToken };
      const options = { method: String(method || "GET").toUpperCase(), headers };
      if (body !== null && typeof body !== "undefined") {
        headers["Content-Type"] = "application/json";
        options.body = JSON.stringify(body);
      }
      return send(url.toString(), options);
    }
    function oauthPost(path, values) {
      const url = new URL(String(path || ""), baseUrl.replace(/\/$/, "") + "/");
      const body = Object.keys(values || {}).map(
        (key2) => encodeURIComponent(key2) + "=" + encodeURIComponent(String(values[key2]))
      ).join("&");
      return send(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body
      });
    }
    return Object.freeze({ request: apiRequest, oauthPost });
  }

  // src/infrastructure/simkl-rate-limit.js
  var EASTERN_TIME_ZONE = "America/New_York";
  var easternDateTime = new Intl.DateTimeFormat("en-US-u-ca-gregory-nu-latn", {
    timeZone: EASTERN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });
  function partsAt(timestamp) {
    const parts = Object.fromEntries(easternDateTime.formatToParts(new Date(timestamp)).filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]));
    return {
      year: parts.year,
      month: parts.month,
      day: parts.day,
      hour: parts.hour,
      minute: parts.minute,
      second: parts.second
    };
  }
  function nextSimklQuotaResetAt(now = Date.now()) {
    const current = partsAt(now);
    const targetWallClock = Date.UTC(current.year, current.month - 1, current.day + 1);
    let candidate = targetWallClock;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const local = partsAt(candidate);
      const representedAsUtc = Date.UTC(
        local.year,
        local.month - 1,
        local.day,
        local.hour,
        local.minute,
        local.second
      );
      const correction = targetWallClock - representedAsUtc;
      candidate += correction;
      if (correction === 0) break;
    }
    return candidate;
  }

  // src/infrastructure/request-governor.js
  var ProviderQueueOverflowError = class extends Error {
    constructor(scope, limit) {
      super("Provider request queue is full");
      this.name = "ProviderQueueOverflowError";
      this.code = "PROVIDER_QUEUE_FULL";
      this.scope = scope;
      this.limit = limit;
    }
  };
  function isScrobbleLock(error) {
    const code = String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || "");
    return Number(error == null ? void 0 : error.status) === 400 && /rate.?limit/i.test(code + " " + String((error == null ? void 0 : error.message) || ""));
  }
  function isRateLimit(error) {
    return Number(error == null ? void 0 : error.status) === 429 || (error == null ? void 0 : error.apiCode) === "user_limit_exceeded" || (error == null ? void 0 : error.code) === "user_limit_exceeded" || isScrobbleLock(error);
  }
  function rateLimitDelay(error, defaultCooldownMs, scrobbleCooldownMs, now) {
    if (Number.isFinite(error == null ? void 0 : error.retryAfterMs) && error.retryAfterMs > 0) return error.retryAfterMs;
    if (Number.isFinite(error == null ? void 0 : error.resetAt) && error.resetAt > now) return error.resetAt - now;
    if (isScrobbleLock(error)) return scrobbleCooldownMs;
    return defaultCooldownMs;
  }
  function isTransient(error) {
    const status = Number((error == null ? void 0 : error.status) || 0);
    return status === 0 || status >= 500;
  }
  function createRequestGovernor({
    now = () => Date.now(),
    setTimer = setTimeout,
    clearTimer = clearTimeout,
    defaultCooldownMs = 6e4,
    scrobbleCooldownMs = 2e4,
    maxConcurrent = 1,
    maxQueued = 100,
    getIntervalMs = 100,
    postIntervalMs = 1e3,
    otherIntervalMs = 1e3
  } = {}) {
    if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1) throw new TypeError("maxConcurrent must be >= 1");
    if (!Number.isInteger(maxQueued) || maxQueued < 0) throw new TypeError("maxQueued must be >= 0");
    const cooldowns = /* @__PURE__ */ new Map();
    const inflight = /* @__PURE__ */ new Map();
    const cache = /* @__PURE__ */ new Map();
    const queues = /* @__PURE__ */ new Map();
    function scopeKey(providerId, accountId) {
      return String(providerId) + ":" + String(accountId || "anonymous");
    }
    function intervalFor(method) {
      if (method === "GET") return Math.max(0, getIntervalMs);
      if (method === "POST") return Math.max(0, postIntervalMs);
      return Math.max(0, otherIntervalMs);
    }
    function scheduleDrain(scope, delay) {
      const scheduler = queues.get(scope);
      if (!scheduler || scheduler.timer !== null) return;
      scheduler.timer = setTimer(() => {
        scheduler.timer = null;
        drain(scope);
      }, Math.max(0, delay));
    }
    function drain(scope) {
      var _a;
      const scheduler = queues.get(scope);
      if (!scheduler || scheduler.active >= maxConcurrent || !scheduler.queue.length) return;
      const retryAt = cooldowns.get(scope) || 0;
      if (retryAt > now()) {
        scheduleDrain(scope, retryAt - now());
        return;
      }
      if (retryAt) cooldowns.delete(scope);
      const job = scheduler.queue[0];
      const interval = intervalFor(job.method);
      const lastDispatchAt = (_a = scheduler.lastDispatchAt[job.method]) != null ? _a : -Infinity;
      const nextDispatchAt = lastDispatchAt + interval;
      if (nextDispatchAt > now()) {
        scheduleDrain(scope, nextDispatchAt - now());
        return;
      }
      scheduler.queue.shift();
      scheduler.active += 1;
      scheduler.lastDispatchAt[job.method] = now();
      Promise.resolve().then(job.run).then(job.resolve, job.reject).finally(() => {
        scheduler.active -= 1;
        drain(scope);
      });
    }
    function enqueue(scope, method, run) {
      const scheduler = queues.get(scope) || {
        active: 0,
        queue: [],
        timer: null,
        lastDispatchAt: {}
      };
      queues.set(scope, scheduler);
      if (scheduler.queue.length >= maxQueued) {
        return Promise.reject(new ProviderQueueOverflowError(scope, maxQueued));
      }
      const promise = new Promise((resolve, reject) => {
        scheduler.queue.push({ method, run, resolve, reject });
      });
      drain(scope);
      return promise;
    }
    function execute({
      providerId,
      accountId,
      operation,
      method = String(operation || "").trim().split(/\s+/, 1)[0].toUpperCase(),
      run,
      cacheKey = null,
      cacheTtlMs = 0,
      deduplicate = true,
      retryReadOnce = false
    }) {
      if (!providerId || typeof run !== "function") throw new TypeError("providerId and run() are required");
      const scope = scopeKey(providerId, accountId);
      const normalizedMethod = String(method || "GET").toUpperCase();
      const timestamp = now();
      const requestKey = cacheKey ? scope + ":cache:" + cacheKey : null;
      if (requestKey && cacheTtlMs > 0) {
        const cached = cache.get(requestKey);
        if (cached && cached.expiresAt > timestamp) return Promise.resolve(cached.value);
      }
      if (requestKey && deduplicate && inflight.has(requestKey)) return inflight.get(requestKey);
      const runWithPolicy = async () => {
        let attempt = 0;
        while (true) {
          try {
            const value = await run();
            if (requestKey && cacheTtlMs > 0) cache.set(requestKey, { value, expiresAt: now() + cacheTtlMs });
            return value;
          } catch (error) {
            if (isRateLimit(error)) {
              const proposedRetryAt = now() + rateLimitDelay(error, defaultCooldownMs, scrobbleCooldownMs, now());
              const existingRetryAt = cooldowns.get(scope) || 0;
              cooldowns.set(scope, Math.max(existingRetryAt, proposedRetryAt));
              throw error;
            }
            if (!retryReadOnce || attempt >= 1 || !isTransient(error)) throw error;
            attempt += 1;
          }
        }
      };
      const task = enqueue(scope, normalizedMethod, runWithPolicy);
      if (requestKey && deduplicate) {
        inflight.set(requestKey, task);
        task.finally(() => {
          if (inflight.get(requestKey) === task) inflight.delete(requestKey);
        }).catch(() => {
        });
      }
      return task;
    }
    function invalidate({ providerId, accountId, cacheKey = null }) {
      const scope = scopeKey(providerId, accountId);
      if (cacheKey) cache.delete(scope + ":cache:" + cacheKey);
      else for (const key2 of cache.keys()) if (key2.startsWith(scope + ":cache:")) cache.delete(key2);
    }
    function getCooldown(providerId, accountId) {
      const scope = scopeKey(providerId, accountId);
      const retryAt = cooldowns.get(scope) || 0;
      return retryAt > now() ? retryAt : 0;
    }
    function getQueueState(providerId, accountId) {
      const scheduler = queues.get(scopeKey(providerId, accountId)) || { active: 0, queue: [], timer: null };
      return {
        active: scheduler.active,
        queued: scheduler.queue.length,
        cooldownUntil: cooldowns.get(scopeKey(providerId, accountId)) || 0
      };
    }
    return Object.freeze({ execute, invalidate, getCooldown, getQueueState });
  }

  // src/providers/simkl/auth.js
  var CLIENT_ID_KEY = "lampa_sync_simkl_client_id";
  var AUTH_KEY = "lampa_sync_simkl_auth_v2";
  var REMEMBER_KEY = "lampa_sync_remember_auth";
  var REFRESH_KEY = "lampa_sync_simkl_refresh_token_v1";
  var ACCOUNT_STATUS_KEY = "lampa_sync_provider_account_status";
  var REFRESH_LIFETIME_MS = 180 * 24 * 60 * 60 * 1e3;
  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function nowIso(now) {
    return new Date(now()).toISOString();
  }
  function createSimklAuthAdapter({ storage, http, now = () => Date.now() } = {}) {
    if (!storage || !http || typeof http.oauthPost !== "function") {
      throw new TypeError("Storage and Simkl OAuth transport are required");
    }
    let auth = null;
    let refreshPromise = null;
    let devicePollId = 0;
    let accountStatus = storage.get(ACCOUNT_STATUS_KEY, null);
    function getClientId() {
      return String(storage.get(CLIENT_ID_KEY, "") || "").trim();
    }
    function rememberEnabled() {
      const value = storage.get(REMEMBER_KEY, false);
      return value === true || value === "true" || value === 1;
    }
    function clearRememberedRefresh() {
      storage.set(REFRESH_KEY, null);
    }
    function clearAuth() {
      auth = null;
      storage.set(AUTH_KEY, null);
      clearRememberedRefresh();
      storage.set(ACCOUNT_STATUS_KEY, null);
      accountStatus = null;
    }
    function persistRefreshToken(value) {
      if (!rememberEnabled() || !(value == null ? void 0 : value.client_id) || !(value == null ? void 0 : value.refresh_token)) return false;
      const saved = {
        client_id: String(value.client_id),
        refresh_token: String(value.refresh_token),
        refresh_expires_at: now() + REFRESH_LIFETIME_MS,
        saved_at: nowIso(now)
      };
      storage.set(REFRESH_KEY, saved);
      const check = storage.get(REFRESH_KEY, null);
      return isObject(check) && check.client_id === saved.client_id && check.refresh_token === saved.refresh_token;
    }
    function acceptTokenResponse(tokenData, clientId, { resetAccount = false } = {}) {
      if (!isObject(tokenData) || !tokenData.access_token || !tokenData.refresh_token) {
        throw new Error("Simkl OAuth token response is incomplete");
      }
      const scope = String(tokenData.scope || "");
      if (!scope.split(/\s+/).includes("media:write")) {
        throw new Error("Simkl AUTH V2 did not grant media:write");
      }
      if (resetAccount) {
        accountStatus = null;
        storage.set(ACCOUNT_STATUS_KEY, null);
      }
      auth = {
        client_id: String(clientId),
        access_token: String(tokenData.access_token),
        refresh_token: String(tokenData.refresh_token),
        expires_at: now() + (Number(tokenData.expires_in) || 604800) * 1e3,
        scope,
        connected_at: nowIso(now)
      };
      if (rememberEnabled() && !persistRefreshToken(auth)) {
        throw new Error("Could not persist the Simkl refresh token");
      }
      storage.set(AUTH_KEY, null);
      return auth;
    }
    async function refreshAccessToken() {
      if (refreshPromise) return refreshPromise;
      if (!(auth == null ? void 0 : auth.refresh_token)) throw new Error("Simkl is not connected");
      const current = auth;
      refreshPromise = http.oauthPost("/oauth2/token", {
        grant_type: "refresh_token",
        client_id: current.client_id,
        refresh_token: current.refresh_token
      }).then((data) => acceptTokenResponse(data, current.client_id)).then((value) => value.access_token).catch((error) => {
        if (Number(error.status) === 400 || Number(error.status) === 401) clearAuth();
        throw error;
      }).finally(() => {
        refreshPromise = null;
      });
      return refreshPromise;
    }
    async function restore() {
      const clientId = getClientId();
      if (!clientId) return { state: "client-id-missing" };
      const legacySession = storage.get(AUTH_KEY, null);
      if (isObject(legacySession) && legacySession.client_id !== clientId) storage.set(AUTH_KEY, null);
      if (isObject(legacySession) && legacySession.client_id === clientId && legacySession.access_token && legacySession.refresh_token) {
        auth = {
          ...legacySession,
          expires_at: Number(legacySession.expires_at) || 0
        };
        storage.set(AUTH_KEY, null);
        if (rememberEnabled()) persistRefreshToken(auth);
        return { state: "session-restored" };
      }
      if (!rememberEnabled()) {
        clearRememberedRefresh();
        return { state: "not-remembering" };
      }
      const saved = storage.get(REFRESH_KEY, null);
      if (!isObject(saved) || !saved.refresh_token) return { state: "not-connected" };
      if (saved.client_id !== clientId) {
        clearRememberedRefresh();
        return { state: "client-id-mismatch" };
      }
      if (Number(saved.refresh_expires_at) <= now()) {
        clearRememberedRefresh();
        return { state: "refresh-expired" };
      }
      auth = {
        client_id: clientId,
        access_token: "",
        refresh_token: String(saved.refresh_token),
        expires_at: 0,
        scope: "media:read media:write",
        connected_at: saved.saved_at || nowIso(now)
      };
      await refreshAccessToken();
      return { state: "restored" };
    }
    function setClientId(value) {
      const next = String(value || "").trim();
      if (!next) throw new TypeError("Simkl Client ID cannot be empty");
      if (getClientId() !== next) clearAuth();
      storage.set(CLIENT_ID_KEY, next);
      return next;
    }
    function setRememberEnabled(enabled) {
      storage.set(REMEMBER_KEY, Boolean(enabled));
      if (!enabled) clearRememberedRefresh();
      else if (auth) persistRefreshToken(auth);
    }
    async function requestDeviceCode() {
      const clientId = getClientId();
      if (!clientId) throw new Error("Simkl AUTH V2 Client ID is not configured");
      return http.oauthPost("/oauth2/device", {
        client_id: clientId,
        scope: "media:read media:write"
      });
    }
    async function exchangeDeviceCode(deviceCode) {
      const clientId = getClientId();
      if (!deviceCode) throw new TypeError("Device code is required");
      const tokenData = await http.oauthPost("/oauth2/token", {
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        client_id: clientId,
        device_code: deviceCode
      });
      return acceptTokenResponse(tokenData, clientId, { resetAccount: true });
    }
    function cancelDeviceAuthorization() {
      devicePollId += 1;
    }
    async function pollDeviceAuthorization(device, {
      onPending = null,
      isCancelled = () => false,
      sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
    } = {}) {
      if (!isObject(device) || !device.device_code) throw new TypeError("Simkl device authorization response is invalid");
      const clientId = getClientId();
      const pollId = ++devicePollId;
      const expiresAt = now() + Math.max(1, Number(device.expires_in) || 900) * 1e3;
      let intervalMs = Math.max(5, Number(device.interval) || 5) * 1e3;
      while (now() < expiresAt) {
        if (pollId !== devicePollId || isCancelled()) {
          const error2 = new Error("Simkl device authorization was cancelled");
          error2.code = "AUTH_CANCELLED";
          throw error2;
        }
        await sleep(Math.min(intervalMs, Math.max(0, expiresAt - now())));
        if (pollId !== devicePollId || isCancelled()) {
          const error2 = new Error("Simkl device authorization was cancelled");
          error2.code = "AUTH_CANCELLED";
          throw error2;
        }
        if (now() >= expiresAt) break;
        try {
          const tokenData = await http.oauthPost("/oauth2/token", {
            grant_type: "urn:ietf:params:oauth:grant-type:device_code",
            client_id: clientId,
            device_code: String(device.device_code)
          });
          if (pollId !== devicePollId || isCancelled()) {
            const error2 = new Error("Simkl device authorization was cancelled");
            error2.code = "AUTH_CANCELLED";
            throw error2;
          }
          return acceptTokenResponse(tokenData, clientId, { resetAccount: true });
        } catch (error2) {
          const code = String((error2 == null ? void 0 : error2.apiCode) || (error2 == null ? void 0 : error2.code) || "").toLowerCase();
          if (code === "authorization_pending") {
            onPending == null ? void 0 : onPending({ intervalMs, expiresAt });
            continue;
          }
          if (code === "slow_down") {
            intervalMs += 5e3;
            onPending == null ? void 0 : onPending({ intervalMs, expiresAt, slowDown: true });
            continue;
          }
          if (code === "access_denied" || code === "expired_token" || code === "AUTH_CANCELLED") throw error2;
          throw error2;
        }
      }
      const error = new Error("Simkl device authorization code expired");
      error.code = "EXPIRED_TOKEN";
      throw error;
    }
    async function getAccessToken() {
      if (!(auth == null ? void 0 : auth.refresh_token)) throw new Error("Simkl is not connected");
      if (auth.access_token && Number(auth.expires_at) > now() + 6e4) return auth.access_token;
      return refreshAccessToken();
    }
    function setAccountStatus(status) {
      if (!isObject(status) || !Number.isFinite(Number(status.account_id)) || Number(status.account_id) <= 0) {
        throw new TypeError("Invalid Simkl account status");
      }
      accountStatus = {
        client_id: getClientId(),
        account_id: Number(status.account_id),
        plan: String(status.plan || "unknown"),
        checked_at: String(status.checked_at || nowIso(now))
      };
      storage.set(ACCOUNT_STATUS_KEY, accountStatus);
      return accountStatus;
    }
    function getAccountId() {
      if (!isObject(accountStatus) || accountStatus.client_id !== getClientId()) return "";
      return Number(accountStatus.account_id) > 0 ? String(accountStatus.account_id) : "";
    }
    function isConnected() {
      return Boolean((auth == null ? void 0 : auth.client_id) === getClientId() && (auth == null ? void 0 : auth.refresh_token));
    }
    function disconnect() {
      clearAuth();
    }
    return Object.freeze({
      getClientId,
      setClientId,
      rememberEnabled,
      setRememberEnabled,
      restore,
      requestDeviceCode,
      exchangeDeviceCode,
      pollDeviceAuthorization,
      cancelDeviceAuthorization,
      getAccessToken,
      refreshAccessToken,
      isConnected,
      getAccountId,
      getAccountStatus: () => (accountStatus == null ? void 0 : accountStatus.client_id) === getClientId() ? accountStatus : null,
      setAccountStatus,
      disconnect
    });
  }

  // src/providers/simkl/capabilities.js
  var SIMKL_CAPABILITIES = Object.freeze({
    collections: Object.freeze(["movies", "shows", "anime"]),
    statuses: Object.freeze({
      movies: Object.freeze(["plantowatch", "completed", "dropped"]),
      shows: Object.freeze(["watching", "plantowatch", "hold", "completed", "dropped"]),
      anime: Object.freeze(["watching", "plantowatch", "hold", "completed", "dropped"])
    }),
    features: Object.freeze({
      scrobbling: true,
      watchlist: true,
      history: true,
      ratings: true,
      removeFromLibrary: true
    })
  });

  // src/providers/contracts.js
  var ITEM_COLLECTIONS = Object.freeze(["movies", "shows", "anime"]);
  var SIMKL_STATUSES = Object.freeze(["watching", "plantowatch", "hold", "completed", "dropped"]);
  function assertProvider(provider) {
    if (!provider || typeof provider.id !== "string" || !provider.id) throw new TypeError("Provider id is required");
    if (!provider.capabilities || typeof provider.request !== "function") {
      throw new TypeError("Provider must expose capabilities and request()");
    }
    return provider;
  }
  function supportsStatus(provider, collection, status) {
    var _a;
    const allowed = ((_a = provider.capabilities.statuses) == null ? void 0 : _a[collection]) || [];
    return allowed.includes(status);
  }

  // src/providers/simkl/adapter.js
  function createSimklProviderAdapter({ http, auth, governor }) {
    if (!http || typeof http.request !== "function") throw new TypeError("Simkl HTTP transport is required");
    if (!auth || typeof auth.getAccountId !== "function") throw new TypeError("Simkl AUTH V2 adapter is required");
    if (!governor || typeof governor.execute !== "function") throw new TypeError("Shared request governor is required");
    const provider = {
      id: "simkl",
      capabilities: SIMKL_CAPABILITIES,
      isConnected: () => auth.isConnected(),
      getAccountId: () => auth.getAccountId(),
      invalidateCache(cacheKey = null) {
        governor.invalidate({ providerId: "simkl", accountId: auth.getAccountId(), cacheKey });
      },
      request(method, path, body = null, options = {}) {
        const accountId = auth.getAccountId();
        const normalizedMethod = String(method).toUpperCase();
        const request = governor.execute({
          providerId: "simkl",
          accountId,
          operation: normalizedMethod + " " + path,
          method: normalizedMethod,
          cacheKey: options.cacheKey || null,
          cacheTtlMs: options.cacheTtlMs || 0,
          deduplicate: options.deduplicate !== false,
          retryReadOnce: options.retryReadOnce === true && normalizedMethod === "GET",
          run: async () => {
            const requestClientId = auth.getClientId();
            const send = async () => {
              const accessToken = await auth.getAccessToken();
              if (auth.getClientId() !== requestClientId || accountId && auth.getAccountId() !== accountId) {
                const contextError = new Error("Simkl account changed before request dispatch");
                contextError.code = "ACCOUNT_CONTEXT_CHANGED";
                throw contextError;
              }
              return http.request({ method: normalizedMethod, path, body, accessToken, clientId: requestClientId });
            };
            try {
              return await send();
            } catch (error) {
              if (Number(error.status) !== 401 || error.apiCode === "user_token_required") throw error;
              await auth.refreshAccessToken();
              return send();
            }
          }
        });
        if (normalizedMethod === "GET") return request;
        return request.then((result) => {
          governor.invalidate({ providerId: "simkl", accountId });
          return result;
        });
      },
      async getAllItems(collection, options = {}) {
        if (!SIMKL_CAPABILITIES.collections.includes(collection)) throw new TypeError("Unknown Simkl collection");
        return provider.request("GET", "/sync/all-items/" + collection, null, {
          cacheKey: options.cacheKey || "all-items:" + collection,
          cacheTtlMs: options.cacheTtlMs || 0,
          retryReadOnce: true
        });
      }
    };
    return assertProvider(provider);
  }

  // src/providers/simkl/account.js
  var ACCOUNT_PLANS = /* @__PURE__ */ new Set(["free", "pro", "vip"]);
  function createSimklAccountService({ auth, provider, now = () => Date.now() } = {}) {
    if (!auth || typeof auth.isConnected !== "function" || typeof auth.setAccountStatus !== "function") {
      throw new TypeError("Simkl AUTH V2 adapter is required");
    }
    if (!provider || typeof provider.request !== "function") {
      throw new TypeError("Simkl provider adapter is required");
    }
    async function refresh() {
      if (!auth.isConnected()) return null;
      const data = await provider.request("GET", "/users/settings", null, {
        cacheKey: null,
        cacheTtlMs: 0,
        retryReadOnce: true
      });
      const account = data == null ? void 0 : data.account;
      const accountId = Number(account == null ? void 0 : account.id);
      const plan = String((account == null ? void 0 : account.type) || "").toLowerCase();
      if (!Number.isFinite(accountId) || accountId <= 0 || !ACCOUNT_PLANS.has(plan)) {
        throw new Error("Simkl returned an invalid account settings response");
      }
      return auth.setAccountStatus({
        account_id: accountId,
        plan,
        checked_at: new Date(now()).toISOString()
      });
    }
    return Object.freeze({
      id: "simkl-account",
      refresh,
      getStatus: () => auth.getAccountStatus(),
      getAccountId: () => auth.getAccountId()
    });
  }

  // src/lampa/favorites-adapter.js
  function createFavoritesAdapter(Lampa) {
    const favorite = Lampa == null ? void 0 : Lampa.Favorite;
    function requireMethod(name) {
      if (!favorite || typeof favorite[name] !== "function") {
        throw new Error("Lampa Favorite." + name + " is unavailable");
      }
      return favorite[name].bind(favorite);
    }
    return Object.freeze({
      get(type = "wath") {
        const result = requireMethod("get")({ type });
        return Array.isArray(result) ? result : [];
      },
      add(card, type = "wath") {
        return requireMethod("add")(type, card);
      },
      remove(card, type = "wath") {
        return requireMethod("remove")(type, card);
      },
      find(predicate, type = "wath") {
        return this.get(type).filter(predicate);
      },
      on(type, listener) {
        const source = favorite == null ? void 0 : favorite.listener;
        if (!(source == null ? void 0 : source.follow) || typeof listener !== "function") return () => {
        };
        const events = String(type).split(",").map((value) => value.trim()).filter(Boolean);
        events.forEach((eventName) => source.follow(eventName, listener));
        return () => events.forEach((eventName) => {
          var _a;
          return (_a = source.remove) == null ? void 0 : _a.call(source, eventName, listener);
        });
      },
      onStateChange(listener) {
        const source = Lampa == null ? void 0 : Lampa.Listener;
        if (!(source == null ? void 0 : source.follow) || typeof listener !== "function") return () => {
        };
        source.follow("state:changed", listener);
        return () => {
          var _a;
          return (_a = source.remove) == null ? void 0 : _a.call(source, "state:changed", listener);
        };
      }
    });
  }

  // src/lampa/favorite-removal-interceptor.js
  function createFavoriteRemovalInterceptor({
    Lampa,
    favorites,
    isEnabled = () => true,
    isInternalMutation = () => false,
    onRemove
  } = {}) {
    const api = Lampa == null ? void 0 : Lampa.Favorite;
    let originals = null;
    let wrappers = null;
    function isInLater(card) {
      var _a;
      if (!card || card.id === null || typeof card.id === "undefined") return false;
      try {
        const state = (_a = api.check) == null ? void 0 : _a.call(api, card);
        if (state && typeof state.wath !== "undefined") return Boolean(state.wath);
      } catch {
      }
      try {
        return favorites.get("wath").some((item) => item && String(item.id) === String(card.id));
      } catch {
        return false;
      }
    }
    function intercept(where, card) {
      if (where !== "wath" || !isEnabled() || isInternalMutation() || !isInLater(card)) return false;
      try {
        onRemove(card);
      } catch {
      }
      return true;
    }
    function start() {
      if (wrappers) return false;
      if (!api || typeof onRemove !== "function" || typeof api.toggle !== "function" || typeof api.remove !== "function" || typeof api.clear !== "function") {
        return false;
      }
      originals = {
        toggle: api.toggle,
        remove: api.remove,
        clear: api.clear
      };
      wrappers = {
        toggle: function(where, card) {
          if (intercept(where, card)) return false;
          return originals.toggle.apply(this, arguments);
        },
        remove: function(where, card) {
          if (intercept(where, card)) return false;
          return originals.remove.apply(this, arguments);
        },
        clear: function(where, card) {
          if (where !== "wath" || !isEnabled() || isInternalMutation()) {
            return originals.clear.apply(this, arguments);
          }
          if (card) {
            if (intercept(where, card)) return false;
            return originals.clear.apply(this, arguments);
          }
          let cards = [];
          try {
            cards = favorites.get("wath").slice();
          } catch {
          }
          cards.forEach((item) => intercept("wath", item));
          return false;
        }
      };
      api.toggle = wrappers.toggle;
      api.remove = wrappers.remove;
      api.clear = wrappers.clear;
      return true;
    }
    function stop() {
      if (!wrappers) return false;
      if (api.toggle === wrappers.toggle) api.toggle = originals.toggle;
      if (api.remove === wrappers.remove) api.remove = originals.remove;
      if (api.clear === wrappers.clear) api.clear = originals.clear;
      wrappers = null;
      originals = null;
      return true;
    }
    return Object.freeze({ start, stop, isInLater });
  }

  // src/lampa/activity-adapter.js
  function createLampaActivityAdapter({ Lampa, intervalMs = 1e3 } = {}) {
    function current() {
      var _a;
      try {
        if (typeof ((_a = Lampa == null ? void 0 : Lampa.Activity) == null ? void 0 : _a.active) !== "function") return null;
        const active = Lampa.Activity.active();
        if (!active || typeof active !== "object") return null;
        return { component: active.component || null, type: active.type || null };
      } catch {
        return null;
      }
    }
    function isWatchLaterActive() {
      const active = current();
      return Boolean(active && active.component === "favorite" && active.type === "wath");
    }
    function onChange(listener) {
      if (typeof listener !== "function") throw new TypeError("Activity listener must be a function");
      const timer = Lampa.Timer;
      let previous = current();
      let active = true;
      if (previous) listener({ current: previous, previous: null, initial: true });
      if (typeof (timer == null ? void 0 : timer.add) !== "function" || typeof (timer == null ? void 0 : timer.remove) !== "function") {
        return () => {
          active = false;
        };
      }
      const check = () => {
        if (!active) return;
        const next = current();
        if ((next == null ? void 0 : next.component) === (previous == null ? void 0 : previous.component) && (next == null ? void 0 : next.type) === (previous == null ? void 0 : previous.type)) return;
        const before = previous;
        previous = next;
        listener({ current: next, previous: before, initial: false });
      };
      timer.add(intervalMs, check);
      return () => {
        if (!active) return;
        active = false;
        try {
          timer.remove(check);
        } catch {
        }
      };
    }
    function refreshWatchLater() {
      var _a;
      if (!isWatchLaterActive()) return false;
      if (typeof ((_a = Lampa.Listener) == null ? void 0 : _a.send) !== "function") return false;
      Lampa.Listener.send("state:changed", {
        target: "favorite",
        reason: "read"
      });
      return true;
    }
    return Object.freeze({
      isWatchLaterActive,
      current,
      onChange,
      refreshWatchLater
    });
  }

  // src/lampa/playback-adapter.js
  function safeVideoState(Lampa, event) {
    var _a, _b;
    const state = {};
    if (event && typeof event === "object") {
      for (const key2 of ["current", "duration", "percent", "down", "width", "height", "fatal"]) {
        const value = event[key2];
        if (typeof value === "number" || typeof value === "boolean") state[key2] = value;
      }
      if (event.error) state.error = String(event.error).slice(0, 300);
      if (event.code) state.errorCode = String(event.code).slice(0, 80);
    }
    const video = (_b = (_a = Lampa == null ? void 0 : Lampa.PlayerVideo) == null ? void 0 : _a.video) == null ? void 0 : _b.call(_a);
    if (video) {
      for (const key2 of ["currentTime", "duration", "paused", "ended", "seeking", "readyState", "networkState"]) {
        const value = video[key2];
        if (typeof value === "number" && Number.isFinite(value)) state[key2 === "duration" ? "videoDuration" : key2] = value;
        else if (typeof value === "boolean") state[key2] = value;
      }
    }
    return state;
  }
  function readActivity(Lampa) {
    var _a, _b;
    try {
      const active = (_b = (_a = Lampa == null ? void 0 : Lampa.Activity) == null ? void 0 : _a.active) == null ? void 0 : _b.call(_a);
      if (!active || typeof active !== "object") return null;
      return {
        fields: {
          component: active.component,
          title: active.title,
          method: active.method,
          id: active.id,
          source: active.source,
          type: active.type
        },
        movie: active.movie || null,
        card: active.card || null
      };
    } catch {
      return null;
    }
  }
  function readPlayData(Lampa) {
    var _a, _b;
    try {
      return ((_b = (_a = Lampa == null ? void 0 : Lampa.Player) == null ? void 0 : _a.playdata) == null ? void 0 : _b.call(_a)) || null;
    } catch {
      return null;
    }
  }
  function subscribeLampaPlayback(Lampa, publish) {
    var _a, _b;
    const removers = [];
    const playerEvents = {
      start: (data) => publish({
        type: "player:start",
        data: data || null,
        // The Player listener carries the live start payload. Player.playdata()
        // may still be stale when the start event fires.
        playdata: data || readPlayData(Lampa),
        activity: readActivity(Lampa)
      }),
      ready: (data) => publish({
        type: "player:ready",
        data: data || null,
        playdata: data || readPlayData(Lampa),
        activity: readActivity(Lampa)
      }),
      destroy: () => publish({
        type: "player:destroy",
        playdata: readPlayData(Lampa),
        activity: readActivity(Lampa),
        videoState: safeVideoState(Lampa, null)
      }),
      close: (event) => publish({
        type: "player:close",
        data: (event == null ? void 0 : event.data) || null,
        playdata: (event == null ? void 0 : event.data) || null,
        activity: readActivity(Lampa)
      }),
      external: (data) => publish({
        type: "player:external",
        data: data || null,
        playdata: data || readPlayData(Lampa),
        activity: readActivity(Lampa)
      })
    };
    const videoEvents = ["play", "pause", "timeupdate", "seeking", "seeked", "ended", "error", "loadeddata", "canplay"];
    const playerListener = (_a = Lampa == null ? void 0 : Lampa.Player) == null ? void 0 : _a.listener;
    const videoListener = (_b = Lampa == null ? void 0 : Lampa.PlayerVideo) == null ? void 0 : _b.listener;
    if (playerListener == null ? void 0 : playerListener.follow) {
      for (const [name, handler] of Object.entries(playerEvents)) {
        playerListener.follow(name, handler);
        if (playerListener.remove) removers.push(() => playerListener.remove(name, handler));
      }
    }
    if (videoListener == null ? void 0 : videoListener.follow) {
      for (const name of videoEvents) {
        const handler = (event) => publish({
          type: "video:" + name,
          details: safeVideoState(Lampa, event),
          activity: readActivity(Lampa)
        });
        videoListener.follow(name, handler);
        if (videoListener.remove) removers.push(() => videoListener.remove(name, handler));
      }
    }
    return () => {
      for (const remove of removers.splice(0)) {
        try {
          remove();
        } catch {
        }
      }
    };
  }
  function createPlaybackAdapter({ Lampa = null, subscribe = null } = {}) {
    const listeners = /* @__PURE__ */ new Set();
    let unsubscribeSource = null;
    function publish(event) {
      for (const listener of [...listeners]) {
        try {
          listener(Object.freeze({ ...event }));
        } catch (error) {
          console.error("[Lampa Sync] Playback listener failed", error);
        }
      }
    }
    return Object.freeze({
      start() {
        if (unsubscribeSource) return;
        const subscribeFn = subscribe || (Lampa ? (listener) => subscribeLampaPlayback(Lampa, listener) : null);
        if (typeof subscribeFn === "function") unsubscribeSource = subscribeFn(publish) || null;
      },
      stop() {
        if (typeof unsubscribeSource === "function") unsubscribeSource();
        unsubscribeSource = null;
      },
      onEvent(listener) {
        if (typeof listener !== "function") throw new TypeError("Playback listener must be a function");
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      publish
    });
  }

  // src/playback/normalizer.js
  function isObject2(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function toInteger(value) {
    if (value === null || typeof value === "undefined" || value === "") return null;
    const number = Number.parseInt(value, 10);
    return Number.isSafeInteger(number) ? number : null;
  }
  function readPlaybackFields(session) {
    const activity = isObject2(session == null ? void 0 : session.activity) ? session.activity : {};
    const playdata = isObject2(session == null ? void 0 : session.playdata) ? session.playdata : {};
    return Object.assign(
      {},
      isObject2(activity.fields) ? activity.fields : {},
      isObject2(activity.timeline) ? activity.timeline : {},
      playdata,
      isObject2(playdata.timeline) ? playdata.timeline : {},
      isObject2(playdata.fields) ? playdata.fields : {}
    );
  }
  function parseOnlineModEpisodeCoordinates(label) {
    if (typeof label !== "string") return null;
    const match = label.trim().match(/^S(\d+)\s*\/\s*Series\s+(\d+)$/i);
    if (!match) return null;
    const seasonIndex = Number.parseInt(match[1], 10);
    const episode = Number.parseInt(match[2], 10);
    if (!Number.isSafeInteger(seasonIndex) || !Number.isSafeInteger(episode) || episode < 1) return null;
    return { season: seasonIndex + 1, episode };
  }
  function createOnlineModPluginAdapter() {
    return Object.freeze({
      id: "online-mod",
      resolve(session) {
        var _a, _b, _c;
        const component = String(((_b = (_a = session == null ? void 0 : session.activity) == null ? void 0 : _a.fields) == null ? void 0 : _b.component) || "").toLowerCase();
        if (component !== "online_mod") return null;
        const coordinates = parseOnlineModEpisodeCoordinates((_c = session == null ? void 0 : session.playdata) == null ? void 0 : _c.title);
        return {
          source: "plugin:online-mod",
          priority: 100,
          ...coordinates || {},
          suppressPlayerTitle: true
        };
      }
    });
  }
  function createTemplateSelectionCoordinatesAdapter({ Lampa } = {}) {
    const itemData = /* @__PURE__ */ new WeakMap();
    const timelineData = /* @__PURE__ */ new Map();
    let started = false;
    const restorers = [];
    function rememberTimeline(data) {
      const timeline = data == null ? void 0 : data.timeline;
      const season = toInteger(data == null ? void 0 : data.season);
      const episode = toInteger(data == null ? void 0 : data.episode);
      if (timeline === null || typeof timeline === "undefined" || season === null || season < 0 || episode === null || episode < 1) return;
      timelineData.set(timeline, {
        season,
        episode,
        episodeTitle: typeof data.title === "string" ? data.title : null
      });
      while (timelineData.size > 1e3) timelineData.delete(timelineData.keys().next().value);
    }
    function decorate(entry) {
      if (!isObject2(entry)) return entry;
      const coordinates = timelineData.get(entry.timeline);
      if (!coordinates) return entry;
      return {
        ...entry,
        season: coordinates.season,
        episode: coordinates.episode,
        lampa_sync_playback: {
          adapter: "template-selection-coordinates",
          season: coordinates.season,
          episode: coordinates.episode,
          episodeTitle: coordinates.episodeTitle
        }
      };
    }
    function patch(owner, key2, makeWrapper) {
      if (!owner || typeof owner[key2] !== "function") return;
      const original = owner[key2];
      const wrapped = makeWrapper(original);
      owner[key2] = wrapped;
      restorers.push(() => {
        if (owner[key2] === wrapped) owner[key2] = original;
      });
    }
    return Object.freeze({
      id: "template-selection-coordinates",
      start() {
        if (started) return;
        started = true;
        const template = Lampa == null ? void 0 : Lampa.Template;
        if (template && typeof template.get === "function") {
          patch(template, "get", (original) => function(name, data, ...args) {
            const item = original.call(this, name, data, ...args);
            if (!isObject2(data) || !isObject2(item) || typeof item.on !== "function") return item;
            if (toInteger(data.season) === null || toInteger(data.episode) === null) return item;
            itemData.set(item, data);
            const originalOn = item.on;
            let wrappedOn;
            wrappedOn = function(eventName, ...onArgs) {
              if (eventName === "hover:enter") rememberTimeline(itemData.get(item));
              return originalOn.call(this, eventName, ...onArgs);
            };
            item.on = wrappedOn;
            return item;
          });
        }
        const player = Lampa == null ? void 0 : Lampa.Player;
        patch(player, "play", (original) => function(data, ...args) {
          const enriched = decorate(data);
          if (isObject2(enriched) && Array.isArray(enriched.playlist)) {
            enriched.playlist = enriched.playlist.map(decorate);
          }
          return original.call(this, enriched, ...args);
        });
        patch(player, "playlist", (original) => function(items, ...args) {
          return original.call(this, Array.isArray(items) ? items.map(decorate) : items, ...args);
        });
      },
      stop() {
        if (!started) return;
        for (const restore of restorers.splice(0).reverse()) {
          try {
            restore();
          } catch {
          }
        }
        timelineData.clear();
        started = false;
      },
      resolve(session) {
        var _a;
        const marker = (_a = session == null ? void 0 : session.playdata) == null ? void 0 : _a.lampa_sync_playback;
        if (!isObject2(marker) || marker.adapter !== "template-selection-coordinates") return null;
        return {
          source: "balancer:template-selection-coordinates",
          priority: 200,
          season: toInteger(marker.season),
          episode: toInteger(marker.episode),
          episodeTitle: typeof marker.episodeTitle === "string" ? marker.episodeTitle : null
        };
      }
    });
  }
  function createPlaybackNormalizer({
    Lampa = null,
    pluginAdapters = [createOnlineModPluginAdapter()],
    balancerAdapters = [createTemplateSelectionCoordinatesAdapter({ Lampa })]
  } = {}) {
    const plugins = /* @__PURE__ */ new Map();
    const balancers = /* @__PURE__ */ new Map();
    const activeStops = /* @__PURE__ */ new Map();
    let started = false;
    function register(target, adapter, kind) {
      if (!adapter || typeof adapter.id !== "string" || !adapter.id || typeof adapter.resolve !== "function") {
        throw new TypeError("A playback " + kind + " adapter requires id and resolve()");
      }
      if (target.has(adapter.id)) throw new Error("Duplicate playback " + kind + " adapter: " + adapter.id);
      target.set(adapter.id, adapter);
      if (kind === "balancer" && started && typeof adapter.start === "function") {
        const stop2 = adapter.start();
        if (typeof stop2 === "function") activeStops.set(adapter.id, stop2);
        else if (typeof adapter.stop === "function") activeStops.set(adapter.id, () => adapter.stop());
      }
      let registered = true;
      return () => {
        var _a;
        if (!registered) return;
        registered = false;
        if (kind === "balancer") {
          (_a = activeStops.get(adapter.id)) == null ? void 0 : _a();
          activeStops.delete(adapter.id);
        }
        if (target.get(adapter.id) === adapter) target.delete(adapter.id);
      };
    }
    function start() {
      if (started) return;
      started = true;
      for (const adapter of balancers.values()) {
        if (typeof adapter.start !== "function") continue;
        const stop2 = adapter.start();
        if (typeof stop2 === "function") activeStops.set(adapter.id, stop2);
        else if (typeof adapter.stop === "function") activeStops.set(adapter.id, () => adapter.stop());
      }
    }
    function stop() {
      if (!started) return;
      for (const stop2 of [...activeStops.values()].reverse()) {
        try {
          stop2();
        } catch {
        }
      }
      activeStops.clear();
      started = false;
    }
    function resolve(session, { card = null, fields = null } = {}) {
      const mergedFields = fields || readPlaybackFields(session);
      const episodeField = mergedFields.episode;
      const nestedEpisode = isObject2(episodeField) ? episodeField : null;
      const candidates = [];
      const direct = {
        source: "lampa-event",
        priority: 300,
        season: toInteger(mergedFields.season),
        episode: toInteger(nestedEpisode ? nestedEpisode.number : episodeField)
      };
      if (direct.season === null && nestedEpisode) direct.season = toInteger(nestedEpisode.season);
      if (direct.season === null) direct.season = toInteger(card == null ? void 0 : card.season);
      if (direct.episode === null) direct.episode = toInteger(card == null ? void 0 : card.episode);
      if (direct.season !== null || direct.episode !== null) candidates.push(direct);
      for (const adapter of balancers.values()) {
        try {
          const value = adapter.resolve(session, { card, fields: mergedFields });
          if (value) candidates.push(value);
        } catch {
        }
      }
      for (const adapter of plugins.values()) {
        try {
          const value = adapter.resolve(session, { card, fields: mergedFields });
          if (value) candidates.push(value);
        } catch {
        }
      }
      const valuesFor = (key2) => [...new Set(candidates.map((candidate) => toInteger(candidate[key2])).filter((value) => value !== null))];
      const seasons = valuesFor("season");
      const episodes = valuesFor("episode");
      const conflict = seasons.length > 1 || episodes.length > 1;
      const best = (key2) => candidates.filter((candidate) => candidate[key2] !== null && typeof candidate[key2] !== "undefined").sort((a, b) => (b.priority || 0) - (a.priority || 0))[0];
      const suppressPlayerTitle = candidates.some((candidate) => candidate.suppressPlayerTitle === true);
      const titleCandidate = candidates.filter((candidate) => typeof candidate.episodeTitle === "string" && candidate.episodeTitle.trim()).sort((a, b) => (b.priority || 0) - (a.priority || 0))[0];
      const rawTitle = typeof mergedFields.title === "string" && mergedFields.title !== (card == null ? void 0 : card.title) ? mergedFields.title : null;
      const episodeTitle = (titleCandidate == null ? void 0 : titleCandidate.episodeTitle) || (!suppressPlayerTitle ? rawTitle : null);
      const season = best("season");
      const episode = best("episode");
      return {
        state: conflict ? "conflict" : season && episode && toInteger(season.season) >= 0 && toInteger(episode.episode) > 0 ? "resolved" : "incomplete",
        reason: conflict ? "conflicting_episode_coordinates" : null,
        season: season ? toInteger(season.season) : null,
        episode: episode ? toInteger(episode.episode) : null,
        episodeTitle: episodeTitle || null,
        provenance: {
          season: (season == null ? void 0 : season.source) || null,
          episode: (episode == null ? void 0 : episode.source) || null,
          candidates: candidates.map((candidate) => ({
            source: candidate.source || "unknown",
            season: toInteger(candidate.season),
            episode: toInteger(candidate.episode)
          }))
        }
      };
    }
    for (const adapter of pluginAdapters) register(plugins, adapter, "plugin");
    for (const adapter of balancerAdapters) register(balancers, adapter, "balancer");
    return Object.freeze({
      start,
      stop,
      resolve,
      registerPluginAdapter: (adapter) => register(plugins, adapter, "plugin"),
      registerBalancerAdapter: (adapter) => register(balancers, adapter, "balancer")
    });
  }

  // src/shared/media-identity-resolver.js
  function canonicalId(item) {
    var _a;
    const value = (_a = item == null ? void 0 : item.provider) == null ? void 0 : _a.id;
    return value === null || typeof value === "undefined" || value === "" ? null : String(value);
  }
  function collectionOf(item) {
    var _a;
    return String(((_a = item == null ? void 0 : item.provider) == null ? void 0 : _a.collection) || (item == null ? void 0 : item.collection) || "");
  }
  function normalizedTitle2(value) {
    return String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }
  function titleSet(item) {
    return [
      item == null ? void 0 : item.title,
      item == null ? void 0 : item.name,
      item == null ? void 0 : item.originalTitle,
      item == null ? void 0 : item.original_title,
      item == null ? void 0 : item.originalName,
      item == null ? void 0 : item.original_name
    ].map(normalizedTitle2).filter(Boolean);
  }
  function yearOf(item) {
    var _a, _b, _c, _d, _e, _f, _g;
    const value = (_g = (_d = (_a = item == null ? void 0 : item.year) != null ? _a : item == null ? void 0 : item.releaseYear) != null ? _d : (_c = (_b = item == null ? void 0 : item.release_date) == null ? void 0 : _b.slice) == null ? void 0 : _c.call(_b, 0, 4)) != null ? _g : (_f = (_e = item == null ? void 0 : item.first_air_date) == null ? void 0 : _e.slice) == null ? void 0 : _f.call(_e, 0, 4);
    const year = Number.parseInt(value, 10);
    return Number.isInteger(year) && year > 1800 ? year : null;
  }
  function animeTypeOf(item) {
    var _a, _b;
    const value = (_b = (_a = item == null ? void 0 : item.animeType) != null ? _a : item == null ? void 0 : item.anime_type) != null ? _b : null;
    return value === null || typeof value === "undefined" ? "" : String(value).toLowerCase();
  }
  function runtimeOf(item) {
    var _a, _b, _c;
    const format = String((item == null ? void 0 : item.mediaFormat) || (item == null ? void 0 : item.media_format) || (collectionOf(item) === "movies" ? "movie" : "")).toLowerCase();
    if (format !== "movie" && format !== "film") return null;
    const value = (_c = (_b = (_a = item == null ? void 0 : item.runtime) != null ? _a : item == null ? void 0 : item.duration) != null ? _b : item == null ? void 0 : item.runtime_minutes) != null ? _c : null;
    const runtime = Number.parseFloat(value);
    return Number.isFinite(runtime) && runtime > 0 ? runtime : null;
  }
  function externalIdMatches(left, right) {
    const leftIds = (left == null ? void 0 : left.externalIds) || (left == null ? void 0 : left.ids) || {};
    const rightIds = (right == null ? void 0 : right.externalIds) || (right == null ? void 0 : right.ids) || {};
    return Object.entries(leftIds).some(([namespace, value]) => {
      if (namespace === "simkl" || namespace === "simkl_id" || value === null || typeof value === "undefined" || value === "") return false;
      const candidate = rightIds[String(namespace).toLowerCase()];
      return candidate !== null && typeof candidate !== "undefined" && candidate !== "" && String(value).toLowerCase() === String(candidate).toLowerCase();
    });
  }
  function metadataCompatibility(target, candidate) {
    if (collectionOf(target) === "anime" && animeTypeOf(target)) {
      if (animeTypeOf(candidate) !== animeTypeOf(target)) {
        return { compatible: false, reason: "anime-type-mismatch" };
      }
    }
    const targetTitles = titleSet(target);
    const candidateTitles = titleSet(candidate);
    if (targetTitles.length && candidateTitles.length && !targetTitles.some((title) => candidateTitles.includes(title))) {
      return { compatible: false, reason: "title-mismatch" };
    }
    const targetYear = yearOf(target);
    const candidateYear = yearOf(candidate);
    if (targetYear && candidateYear && Math.abs(targetYear - candidateYear) > 1) {
      return { compatible: false, reason: "year-mismatch" };
    }
    const targetRuntime = runtimeOf(target);
    const candidateRuntime = runtimeOf(candidate);
    if (targetRuntime && candidateRuntime) {
      const tolerance = Math.max(3, Math.min(5, targetRuntime * 0.05));
      if (Math.abs(targetRuntime - candidateRuntime) > tolerance) {
        return { compatible: false, reason: "runtime-mismatch", runtimeKnown: true };
      }
    }
    return { compatible: true, runtimeKnown: Boolean(targetRuntime && candidateRuntime) };
  }
  function resolveCompatibleCandidates(target, candidates, method) {
    const compatible = candidates.map((candidate) => ({
      candidate,
      evidence: metadataCompatibility(target, candidate)
    })).filter((item) => item.evidence.compatible);
    const targetAnimeType = animeTypeOf(target) || (String((target == null ? void 0 : target.mediaFormat) || (target == null ? void 0 : target.media_format) || "").toLowerCase() === "tv" ? "tv" : String((target == null ? void 0 : target.mediaFormat) || (target == null ? void 0 : target.media_format) || "").toLowerCase() === "movie" ? "movie" : "");
    if (collectionOf(target) === "anime" && targetAnimeType && yearOf(target)) {
      const exactAnimeMatches = candidates.filter(
        (candidate) => animeTypeOf(candidate) === targetAnimeType && yearOf(candidate) === yearOf(target)
      );
      if (exactAnimeMatches.length) {
        return uniqueResult(
          [.../* @__PURE__ */ new Set([...compatible.map((item) => item.candidate), ...exactAnimeMatches])],
          method + "-anime-type-year"
        );
      }
    }
    if (runtimeOf(target) && candidates.length > 1 && compatible.some((item) => !item.evidence.runtimeKnown)) {
      return {
        state: "ambiguous",
        candidates: compatible.map((item) => item.candidate),
        method: method + "-runtime-incomplete"
      };
    }
    return uniqueResult(compatible.map((item) => item.candidate), method);
  }
  function uniqueResult(candidates, method) {
    if (candidates.length === 1) return { state: "resolved", candidate: candidates[0], method };
    if (candidates.length > 1) return { state: "ambiguous", candidates, method };
    return { state: "not-found", method };
  }
  function resolveMediaIdentity(target, candidates) {
    if (!target || !Array.isArray(candidates)) throw new TypeError("target and candidates are required");
    const collection = collectionOf(target);
    const scoped = candidates.filter((candidate) => !collection || !collectionOf(candidate) || collectionOf(candidate) === collection);
    const targetId = canonicalId(target);
    if (targetId) {
      const exact = scoped.filter((candidate) => canonicalId(candidate) === targetId);
      if (exact.length) return uniqueResult(exact, "canonical-provider-id");
      if (scoped.some((candidate) => canonicalId(candidate))) {
        return { state: "not-found", method: "canonical-provider-id-mismatch" };
      }
    }
    const externalMatches = scoped.filter((candidate) => externalIdMatches(target, candidate));
    if (externalMatches.length) {
      return resolveCompatibleCandidates(target, externalMatches, "external-id-metadata");
    }
    if (!yearOf(target) || !titleSet(target).length) return { state: "not-found", method: "insufficient-metadata" };
    const titleYearMatches = scoped.filter((candidate) => yearOf(candidate) && titleSet(target).some((title) => titleSet(candidate).includes(title)));
    return resolveCompatibleCandidates(target, titleYearMatches, "title-year-metadata");
  }

  // src/lampa/media-resolver.js
  function isObject3(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function yearOf2(value) {
    var _a, _b, _c, _d;
    const year = Number.parseInt((value == null ? void 0 : value.year) || ((_b = (_a = value == null ? void 0 : value.release_date) == null ? void 0 : _a.slice) == null ? void 0 : _b.call(_a, 0, 4)) || ((_d = (_c = value == null ? void 0 : value.first_air_date) == null ? void 0 : _c.slice) == null ? void 0 : _d.call(_c, 0, 4)), 10);
    return Number.isInteger(year) && year > 1800 ? year : null;
  }
  function runtimeOf2(value) {
    const runtime = Number.parseFloat((value == null ? void 0 : value.runtime) || (value == null ? void 0 : value.duration) || "");
    return Number.isFinite(runtime) && runtime > 0 ? runtime : null;
  }
  function simklMedia(entry) {
    return (entry == null ? void 0 : entry.movie) || (entry == null ? void 0 : entry.show) || (entry == null ? void 0 : entry.anime) || null;
  }
  function simklIdentity(media, collection, format) {
    const ids = (media == null ? void 0 : media.ids) || {};
    return {
      provider: { id: null, collection },
      externalIds: Object.fromEntries(Object.entries(ids).filter(([namespace, value]) => namespace !== "simkl" && namespace !== "simkl_id" && value !== null && typeof value !== "undefined" && value !== "").map(([namespace, value]) => [namespace.toLowerCase(), String(value)])),
      title: (media == null ? void 0 : media.title) || (media == null ? void 0 : media.name) || "",
      originalTitle: (media == null ? void 0 : media.original_title) || (media == null ? void 0 : media.original_name) || "",
      year: yearOf2(media),
      runtime: runtimeOf2(media),
      mediaFormat: format || (collection === "movies" ? "movie" : "tv")
    };
  }
  function tmdbIdentity(card, collection, format) {
    var _a, _b, _c, _d;
    return {
      provider: { id: null, collection },
      externalIds: {
        tmdb: (card == null ? void 0 : card.id) === null || typeof (card == null ? void 0 : card.id) === "undefined" ? null : String(card.id),
        imdb: (card == null ? void 0 : card.imdb_id) || ((_a = card == null ? void 0 : card.external_ids) == null ? void 0 : _a.imdb_id) || ((_b = card == null ? void 0 : card.ids) == null ? void 0 : _b.imdb) || null,
        tvdb: (card == null ? void 0 : card.tvdb_id) || ((_c = card == null ? void 0 : card.external_ids) == null ? void 0 : _c.tvdb_id) || ((_d = card == null ? void 0 : card.ids) == null ? void 0 : _d.tvdb) || null
      },
      title: (card == null ? void 0 : card.title) || (card == null ? void 0 : card.name) || "",
      originalTitle: (card == null ? void 0 : card.original_title) || (card == null ? void 0 : card.original_name) || "",
      year: yearOf2(card),
      runtime: runtimeOf2(card),
      mediaFormat: format || (collection === "movies" ? "movie" : "tv")
    };
  }
  function createLampaMediaResolver({ Lampa, cardContext, logger = null, enrichIdentityCandidates = null } = {}) {
    var _a, _b;
    if (!(cardContext == null ? void 0 : cardContext.remember)) throw new TypeError("Lampa card context adapter is required");
    const tmdb = ((_b = (_a = Lampa == null ? void 0 : Lampa.Api) == null ? void 0 : _a.sources) == null ? void 0 : _b.tmdb) || null;
    function request(method) {
      if (!tmdb || typeof tmdb.get !== "function") {
        return Promise.reject(new Error("Lampa TMDB source is unavailable"));
      }
      return new Promise((resolve2, reject) => {
        try {
          tmdb.get(method, {}, (data) => {
            if (isObject3(data)) resolve2(data);
            else reject(new Error("TMDB returned an incomplete response"));
          }, () => reject(new Error("TMDB request failed")), { life: 10080 });
        } catch (error) {
          reject(error);
        }
      });
    }
    function mediaFormat(collection, entry) {
      if (collection === "movies") return "movie";
      if (collection === "shows") return "tv";
      const animeType = String((entry == null ? void 0 : entry.anime_type) || "").toLowerCase();
      return animeType === "movie" ? "movie" : "tv";
    }
    function withSimklIdentity(card, media, collection, format) {
      const resolved = {
        ...card,
        title: card.title || card.name || media.title || media.name || "",
        year: yearOf2(card) || yearOf2(media) || void 0,
        runtime: runtimeOf2(card) || runtimeOf2(media) || void 0,
        media_type: format,
        lampa_sync_catalog: collection,
        ids: { ...card.ids || {}, ...media.ids || {}, tmdb: card.id }
      };
      cardContext.remember(resolved, {
        catalog: collection,
        source: "tmdb",
        mediaFormat: format
      });
      return resolved;
    }
    async function enrichCardIdentity(card, collection) {
      var _a2, _b2, _c;
      if (!isObject3(card) || !["movies", "shows", "anime"].includes(collection)) return card;
      const cardContextFormat = ((_b2 = (_a2 = cardContext.resolve) == null ? void 0 : _a2.call(cardContext, card)) == null ? void 0 : _b2.mediaFormat) || "";
      const format = collection === "movies" || collection === "anime" && String(card.media_type || card.type || cardContextFormat).toLowerCase() === "movie" ? "movie" : "tv";
      if (format !== "movie" || runtimeOf2(card)) return card;
      const tmdbId = ((_c = card.ids) == null ? void 0 : _c.tmdb) || (String(card.source || card._source || "").toLowerCase() === "tmdb" ? card.id : null);
      if (tmdbId === null || typeof tmdbId === "undefined" || tmdbId === "") return card;
      const detail = await request("movie/" + encodeURIComponent(String(tmdbId)));
      const targetIdentity = {
        provider: { id: null, collection },
        externalIds: {
          ...card.ids || {},
          tmdb: String(tmdbId)
        },
        title: card.title || card.name || "",
        year: yearOf2(card),
        mediaFormat: format
      };
      const match = resolveMediaIdentity(targetIdentity, [tmdbIdentity(detail, collection, format)]);
      const runtime = runtimeOf2(detail);
      if (match.state !== "resolved" || !runtime) return card;
      const enriched = { ...card, runtime };
      cardContext.remember(enriched, {
        catalog: collection,
        source: card.source || card._source || "tmdb",
        mediaFormat: format
      });
      return enriched;
    }
    function candidateResult(card, method, media, collection, format) {
      if (!(card == null ? void 0 : card.id)) return { state: "mismatch", method, reason: "missing-tmdb-id" };
      const identity = tmdbIdentity(card, collection, format);
      const match = resolveMediaIdentity(simklIdentity(media, collection, format), [identity]);
      if (match.state !== "resolved") {
        return { state: "mismatch", method, reason: match.method, card, identity };
      }
      return {
        state: "resolved",
        method,
        card: withSimklIdentity(card, media, collection, format),
        identity,
        matchMethod: match.method
      };
    }
    function selectCandidates(results, media, collection, format) {
      const valid = results.filter((result) => (result == null ? void 0 : result.state) === "resolved");
      const identities = valid.map((result) => result.identity);
      const match = resolveMediaIdentity(simklIdentity(media, collection, format), identities);
      if (match.state === "resolved") {
        const selected = valid.find((result) => result.identity === match.candidate);
        return selected.card;
      }
      const error = new Error(match.state === "ambiguous" ? "TMDB returned multiple cards for the same external identity" : "TMDB could not confirm the Simkl identity");
      error.code = match.state === "ambiguous" ? "AMBIGUOUS_TMDB_MATCH" : "TMDB_IDENTITY_NOT_FOUND";
      error.details = { method: match.method, candidateCount: identities.length, collection, format };
      throw error;
    }
    async function loadCandidate(id, method, media, collection, format) {
      const card = await request(method + "/" + encodeURIComponent(String(id)));
      return candidateResult(card, method, media, collection, format);
    }
    async function resolve(entry, collection, { candidates = [] } = {}) {
      var _a2, _b2, _c, _d;
      if (!isObject3(entry) || !["movies", "shows", "anime"].includes(collection)) {
        throw new TypeError("A Simkl entry and collection are required");
      }
      let resolvedEntry = entry;
      let media = simklMedia(resolvedEntry);
      if (!isObject3(media)) throw new Error("Simkl media data is missing");
      const format = mediaFormat(collection, resolvedEntry);
      let identity = simklIdentity(media, collection, format);
      if (Array.isArray(candidates) && candidates.length > 1) {
        let peerIdentities = candidates.map((candidate) => simklMedia(candidate)).filter(Boolean).map((peer) => simklIdentity(peer, collection, format));
        let peerMatch = resolveMediaIdentity(identity, peerIdentities);
        if (peerMatch.state === "ambiguous" && typeof enrichIdentityCandidates === "function") {
          const enriched = await enrichIdentityCandidates(collection, candidates, identity);
          const simklId = String((_d = (_c = (_a2 = media.ids) == null ? void 0 : _a2.simkl) != null ? _c : (_b2 = media.ids) == null ? void 0 : _b2.simkl_id) != null ? _d : "");
          candidates = enriched;
          resolvedEntry = candidates.find((candidate) => {
            var _a3, _b3, _c2, _d2;
            const peer = simklMedia(candidate);
            return String((_d2 = (_c2 = (_a3 = peer == null ? void 0 : peer.ids) == null ? void 0 : _a3.simkl) != null ? _c2 : (_b3 = peer == null ? void 0 : peer.ids) == null ? void 0 : _b3.simkl_id) != null ? _d2 : "") === simklId;
          }) || entry;
          media = simklMedia(resolvedEntry);
          identity = simklIdentity(media, collection, format);
          peerIdentities = candidates.map((candidate) => simklMedia(candidate)).filter(Boolean).map((peer) => simklIdentity(peer, collection, format));
          peerMatch = resolveMediaIdentity(identity, peerIdentities);
        }
        if (peerMatch.state === "ambiguous") {
          const error = new Error("Multiple Simkl records share this external identity and cannot be distinguished safely");
          error.code = "AMBIGUOUS_SIMKL_IDENTITY";
          error.details = { collection, method: peerMatch.method, candidates: peerMatch.candidates.length };
          throw error;
        }
      }
      const ids = media.ids || {};
      const methods = [format];
      const tmdbId = ids.tmdb || ids.tmdb_id;
      const externalId = ids.imdb || ids.imdb_id || ids.tvdb || ids.tvdb_id;
      const externalSource = ids.imdb || ids.imdb_id ? "imdb_id" : "tvdb_id";
      if (tmdbId) {
        const results = await Promise.all(methods.map((method) => loadCandidate(tmdbId, method, media, collection, format).catch((error) => ({ state: "error", error, method }))));
        try {
          return selectCandidates(results, media, collection, format);
        } catch (error) {
          if (!externalId || error.code === "AMBIGUOUS_TMDB_MATCH") throw error;
          log("warn", "tmdb_id_identity_mismatch", {
            collection,
            simklId: ids.simkl || ids.simkl_id || null,
            tmdbId: String(tmdbId),
            reason: error.code || "TMDB_IDENTITY_NOT_FOUND"
          });
        }
      }
      if (externalId) {
        const found = await request("find/" + encodeURIComponent(String(externalId)) + "?external_source=" + externalSource);
        const candidates2 = [];
        for (const method of methods) {
          const rows2 = found == null ? void 0 : found[method + "_results"];
          for (const item of Array.isArray(rows2) ? rows2 : []) {
            if (item == null ? void 0 : item.id) candidates2.push({ id: item.id, method });
          }
        }
        if (!candidates2.length) {
          const error = new Error("TMDB external-ID search returned no matching candidates");
          error.code = "TMDB_IDENTITY_NOT_FOUND";
          throw error;
        }
        const results = await Promise.all(candidates2.map(({ id, method }) => loadCandidate(id, method, media, collection, format).catch((error) => ({ state: "error", error, method }))));
        return selectCandidates(results, media, collection, format);
      }
      throw new Error("Simkl item has no usable TMDB, IMDb or TVDB identifier");
    }
    function log(level, event, details) {
      var _a2;
      (_a2 = logger == null ? void 0 : logger[level]) == null ? void 0 : _a2.call(logger, "media_resolver." + event, details);
    }
    return Object.freeze({ resolve, enrichCardIdentity });
  }

  // src/lampa/card-context.js
  var ALLOWED_CATALOGS = /* @__PURE__ */ new Set(["anime", "movies", "shows", "unknown"]);
  function normalizeCatalog(value) {
    const normalized = String(value || "").toLowerCase();
    if (normalized === "movie") return "movies";
    if (normalized === "tv" || normalized === "show") return "shows";
    return ALLOWED_CATALOGS.has(normalized) ? normalized : "unknown";
  }
  function normalizeMediaFormat(card, context) {
    const canonical = (value) => {
      const format = String(value || "").toLowerCase().replace(/[\s_-]+/g, "");
      if (["movie", "movies", "film", "films"].includes(format)) return "movie";
      if (["tv", "show", "shows", "series", "tvshow", "tvshows"].includes(format)) return "tv";
      if (format === "anime") return "anime";
      return "";
    };
    return canonical(card.media_type) || canonical(context.mediaFormat) || canonical(card.type) || (card.number_of_seasons || card.first_air_date ? "tv" : card.release_date && !card.first_air_date ? "movie" : "unknown");
  }
  function normalizeIds(ids = {}) {
    const result = {};
    for (const [namespace, value] of Object.entries(ids || {})) {
      if (value === null || typeof value === "undefined" || value === "") continue;
      result[String(namespace).toLowerCase()] = String(value);
    }
    return result;
  }
  function cardIdentityKeys(card) {
    const mediaFormat = String(card.media_type || card.type || "unknown").toLowerCase();
    const ids = normalizeIds(card.ids || {});
    const keys = Object.keys(ids).sort().map((namespace) => "external:" + namespace + ":" + ids[namespace] + ":" + mediaFormat);
    if (card.id !== null && typeof card.id !== "undefined") {
      keys.push("lampa-id:" + String(card.id) + ":" + mediaFormat);
    }
    return keys;
  }
  function normalizeLampaCard(card, context = {}) {
    if (!card || typeof card !== "object") throw new TypeError("Lampa card must be an object");
    const mediaFormat = normalizeMediaFormat(card, context);
    const explicitCatalog = normalizeCatalog(context.catalog || card.lampa_sync_catalog || card.catalog || card.category || (String(card.type || "").toLowerCase() === "anime" ? "anime" : ""));
    const catalog = explicitCatalog !== "unknown" ? explicitCatalog : mediaFormat === "movie" ? "movies" : mediaFormat === "tv" ? "shows" : "unknown";
    const source = String(context.source || card.source || card._source || "unknown");
    const ids = normalizeIds({
      ...card.ids || {},
      ...card.tmdb_id !== null && typeof card.tmdb_id !== "undefined" && card.tmdb_id !== "" ? { tmdb: card.tmdb_id } : {},
      ...card.imdb_id !== null && typeof card.imdb_id !== "undefined" && card.imdb_id !== "" ? { imdb: card.imdb_id } : {},
      ...card.tvdb_id !== null && typeof card.tvdb_id !== "undefined" && card.tvdb_id !== "" ? { tvdb: card.tvdb_id } : {}
    });
    const sourceName = source.toLowerCase();
    if (!ids.tmdb && ["tmdb", "cub"].includes(sourceName) && card.id !== null && typeof card.id !== "undefined" && card.id !== "") {
      ids.tmdb = String(card.id);
    }
    if (!ids.imdb && sourceName === "imdb" && card.id !== null && typeof card.id !== "undefined" && card.id !== "") {
      ids.imdb = String(card.id);
    }
    if (!ids.tvdb && sourceName === "tvdb" && card.id !== null && typeof card.id !== "undefined" && card.id !== "") {
      ids.tvdb = String(card.id);
    }
    return Object.freeze({
      title: String(card.title || card.name || "").trim(),
      year: Number.parseInt(card.year || (card.release_date || card.first_air_date || "").slice(0, 4), 10) || null,
      runtime: Number.parseFloat(card.runtime || card.duration || "") || null,
      source,
      catalog,
      mediaFormat,
      ids,
      lampaId: card.id === null || typeof card.id === "undefined" ? null : String(card.id),
      raw: card
    });
  }
  function createCardContextAdapter() {
    const byObject = /* @__PURE__ */ new WeakMap();
    const byToken = /* @__PURE__ */ new Map();
    const byIdentity = /* @__PURE__ */ new Map();
    let sequence = 0;
    function remember(card, context = {}) {
      if (!card || typeof card !== "object") throw new TypeError("Lampa card must be an object");
      const normalized = Object.freeze({
        catalog: normalizeCatalog(context.catalog),
        source: String(context.source || card.source || card._source || "unknown"),
        mediaFormat: String(context.mediaFormat || card.media_type || card.type || "unknown").toLowerCase()
      });
      const token = "ctx-" + ++sequence;
      byObject.set(card, normalized);
      byToken.set(token, normalized);
      for (const identity of cardIdentityKeys(card)) {
        const contexts = byIdentity.get(identity) || [];
        if (!contexts.some((entry) => entry.catalog === normalized.catalog && entry.source === normalized.source)) {
          contexts.push(normalized);
        }
        byIdentity.set(identity, contexts);
      }
      try {
        Object.defineProperty(card, "lampa_sync_context_token", {
          configurable: true,
          enumerable: true,
          writable: true,
          value: token
        });
        Object.defineProperty(card, "lampa_sync_catalog", {
          configurable: true,
          enumerable: true,
          writable: true,
          value: normalized.catalog
        });
      } catch {
        card.lampa_sync_context_token = token;
        card.lampa_sync_catalog = normalized.catalog;
      }
      return card;
    }
    function resolve(card) {
      if (!card || typeof card !== "object") return { state: "unknown", catalog: "unknown" };
      const direct = byObject.get(card);
      if (direct) return { state: "resolved", ...direct };
      const token = card.lampa_sync_context_token;
      if (token && byToken.has(token)) return { state: "resolved", ...byToken.get(token) };
      const matches = cardIdentityKeys(card).flatMap((key2) => byIdentity.get(key2) || []);
      const unique = [...new Map(matches.map((entry) => [entry.source + ":" + entry.catalog, entry])).values()];
      if (unique.length === 1) return { state: "resolved", ...unique[0] };
      if (unique.length > 1) return { state: "ambiguous", catalog: "unknown" };
      return { state: "unknown", catalog: "unknown" };
    }
    return Object.freeze({ remember, resolve });
  }

  // src/features/watchlist/status-service.js
  function createStatusService(provider) {
    return Object.freeze({
      listAvailable(identity) {
        var _a, _b;
        const collection = (_a = identity == null ? void 0 : identity.provider) == null ? void 0 : _a.collection;
        return [...((_b = provider.capabilities.statuses) == null ? void 0 : _b[collection]) || []];
      },
      assertAllowed(identity, status) {
        var _a;
        const collection = (_a = identity == null ? void 0 : identity.provider) == null ? void 0 : _a.collection;
        if (!collection) throw new Error("Provider collection is unresolved");
        if (!supportsStatus(provider, collection, status)) {
          const error = new Error("Status is not supported by the active provider collection");
          error.code = "UNSUPPORTED_STATUS";
          error.collection = collection;
          error.status = status;
          throw error;
        }
        return true;
      }
    });
  }

  // src/features/scrobbling/scrobbling.js
  var SCROBBLE_MIN_INTERVAL_MS = 21e3;
  var START_SETTLE_MS = 3e3;
  var STARTUP_PAUSE_IGNORE_MS = 3e3;
  var VIDEO_EVENT_MIN_READY_STATE = 2;
  function isObject4(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function debugSnapshot(value, depth = 0, key2 = "") {
    if (/(?:access|refresh)?_?token|authorization|client.?id|account.?id|password|cookie|secret/i.test(key2)) return "[redacted]";
    if (/(?:url|uri|src|stream|playlist)/i.test(key2)) return "[redacted]";
    if (typeof value === "string") return value.replace(/https?:\/\/[^\s"'<>]+/gi, "[redacted-url]").slice(0, 320);
    if (value === null || typeof value === "undefined" || typeof value === "number" || typeof value === "boolean") return value;
    if (depth >= 5) return Array.isArray(value) ? { type: "array", length: value.length } : { type: "object", keys: Object.keys(value).slice(0, 60) };
    if (Array.isArray(value)) return value.slice(0, 30).map((item) => debugSnapshot(item, depth + 1));
    if (!isObject4(value)) return String(value).slice(0, 160);
    return Object.fromEntries(Object.entries(value).slice(0, 60).map(([childKey, childValue]) => [childKey, debugSnapshot(childValue, depth + 1, childKey)]));
  }
  function parseInteger(value) {
    const number = Number.parseInt(value, 10);
    return Number.isFinite(number) ? number : null;
  }
  function cardIds(card) {
    const result = {};
    if (!isObject4(card)) return result;
    const allowed = [
      "simkl",
      "imdb",
      "tmdb",
      "tvdb",
      "anidb",
      "mal",
      "anilist",
      "kitsu",
      "animeplanet",
      "anisearch"
    ];
    const ids = isObject4(card.ids) ? card.ids : {};
    for (const key2 of allowed) {
      if (ids[key2] !== null && typeof ids[key2] !== "undefined" && ids[key2] !== "") {
        result[key2] = ids[key2];
      }
    }
    const direct = isObject4(card.direct_ids) ? card.direct_ids : {};
    if (direct.tmdb_id && !result.tmdb) result.tmdb = direct.tmdb_id;
    if (direct.imdb_id && !result.imdb) result.imdb = direct.imdb_id;
    if (direct.tvdb_id && !result.tvdb) result.tvdb = direct.tvdb_id;
    const source = String(card.source || "").toLowerCase();
    if (card.id !== null && typeof card.id !== "undefined") {
      if (source === "tmdb" && !result.tmdb) result.tmdb = card.id;
      else if (source === "imdb" && !result.imdb) result.imdb = String(card.id);
      else if (source === "tvdb" && !result.tvdb) result.tvdb = card.id;
    }
    return result;
  }
  function cardYear(card) {
    const year = parseInteger(card == null ? void 0 : card.year);
    if (year) return year;
    const date = String((card == null ? void 0 : card.first_air_date) || (card == null ? void 0 : card.release_date) || "");
    const match = date.match(/^(\d{4})/);
    return match ? Number.parseInt(match[1], 10) : void 0;
  }
  function buildPlaybackMetadata(session, cardContext, playbackNormalizer) {
    var _a;
    const activity = isObject4(session == null ? void 0 : session.activity) ? session.activity : {};
    const playdata = isObject4(session == null ? void 0 : session.playdata) ? session.playdata : {};
    const candidates = [
      activity.movie,
      activity.card,
      playdata.card,
      playdata.movie,
      playdata.object,
      playdata.show,
      playdata.series,
      playdata
    ];
    const card = candidates.find(
      (value) => isObject4(value) && Boolean(value.title || value.name)
    );
    if (!card) return null;
    const title = String(card.title || card.name || "").trim();
    if (!title) return null;
    const context = cardContext.resolve(card);
    if (context.state === "ambiguous") return null;
    const catalog = context.state === "resolved" ? context.catalog : card.lampa_sync_catalog || card.catalog || "unknown";
    const ids = cardIds(card);
    const year = cardYear(card);
    const fields = Object.assign(
      {},
      isObject4(activity.fields) ? activity.fields : {},
      isObject4(activity.timeline) ? activity.timeline : {},
      playdata,
      isObject4(playdata.timeline) ? playdata.timeline : {},
      isObject4(playdata.fields) ? playdata.fields : {}
    );
    const normalizedPlayback = playbackNormalizer.resolve(session, { card, fields });
    const season = normalizedPlayback.season;
    const episode = normalizedPlayback.episode;
    const mediaType = String(
      card.media_type || fields.media_type || card.type || fields.type || ((_a = activity.fields) == null ? void 0 : _a.type) || ""
    ).toLowerCase();
    const isAnime = catalog === "anime" || mediaType.includes("anime") || mediaType.includes("\u0430\u043D\u0438\u043C\u0435");
    const hasAnimeNativeIds = [
      "mal",
      "anidb",
      "anilist",
      "kitsu",
      "animeplanet",
      "anisearch",
      "livechart"
    ].some((key2) => ids[key2] !== null && typeof ids[key2] !== "undefined" && ids[key2] !== "");
    const isSeries = /(^|[^a-z])(tv|show|series|scripted)([^a-z]|$)/.test(mediaType) || Boolean(card.first_air_date || card.number_of_seasons || card.number_of_episodes) || season !== null && season >= 0 || episode !== null && episode > 0;
    let show = null;
    if (isSeries) {
      show = { title, ids };
      if (year) show.year = year;
    }
    return {
      card,
      title,
      ids,
      year,
      fields,
      season,
      episode,
      episodeTitle: normalizedPlayback.episodeTitle,
      coordinateState: normalizedPlayback.state,
      coordinateReason: normalizedPlayback.reason,
      coordinateProvenance: normalizedPlayback.provenance,
      mediaType,
      isAnime,
      hasAnimeNativeIds,
      isSeries,
      show
    };
  }
  function buildSimklItem(session, metadata) {
    if (!metadata || metadata.coordinateState === "conflict") return null;
    const {
      title,
      ids,
      year,
      season,
      episode,
      mediaType,
      isAnime,
      hasAnimeNativeIds,
      isSeries
    } = metadata;
    if (episode !== null && episode > 0) {
      const series = metadata.show || { title, ids };
      if (year) series.year = year;
      if (isAnime && season === null && hasAnimeNativeIds) {
        const result = { anime: series, episode: { number: episode } };
        if (metadata.episodeTitle) result.episode.title = metadata.episodeTitle;
        return result;
      }
      if (season !== null && season >= 0) {
        const result = { show: series, episode: { season, number: episode } };
        if (metadata.episodeTitle) result.episode.title = metadata.episodeTitle;
        return result;
      }
      return null;
    }
    if (isAnime && (mediaType === "movie" || mediaType === "film")) {
      const movie2 = { title, ids };
      if (year) movie2.year = year;
      return { movie: movie2 };
    }
    if (isSeries || mediaType.includes("scripted") || mediaType.includes("series") || mediaType === "tv" || mediaType === "show" || isAnime) return null;
    const movie = { title, ids };
    if (year) movie.year = year;
    return { movie };
  }
  function progressFromState(state) {
    if (!isObject4(state) || typeof state.videoDuration !== "number" || !Number.isFinite(state.videoDuration) || state.videoDuration <= 0 || typeof state.currentTime !== "number" || !Number.isFinite(state.currentTime) || state.currentTime < 0) return 0;
    if (state.ended === true) return 100;
    const progress = state.currentTime / state.videoDuration * 100;
    return Math.max(0, Math.min(100, Math.round(progress * 100) / 100));
  }
  function hasExternalIds(ids) {
    return isObject4(ids) && Object.values(ids).some(
      (value) => value !== null && typeof value !== "undefined" && value !== ""
    );
  }
  function showIdsMatch(left, right) {
    if (!isObject4(left) || !isObject4(right)) return false;
    const keys = ["simkl", "imdb", "tmdb", "tvdb", "mal", "anidb", "anilist", "kitsu"];
    return keys.some((key2) => left[key2] !== null && typeof left[key2] !== "undefined" && left[key2] !== "" && right[key2] !== null && typeof right[key2] !== "undefined" && right[key2] !== "" && String(left[key2]).toLowerCase() === String(right[key2]).toLowerCase());
  }
  function createScrobblingFeature({
    Lampa,
    provider,
    library = null,
    storage,
    cardContext,
    playback = null,
    logger = null,
    onScrobbleStop = null,
    playbackNormalizer = null,
    now = () => Date.now(),
    setTimer = setTimeout,
    clearTimer = clearTimeout
  } = {}) {
    if (!provider || typeof provider.request !== "function") throw new TypeError("Provider adapter is required");
    if (!storage || typeof storage.get !== "function") throw new TypeError("Storage adapter is required");
    if (!cardContext || typeof cardContext.resolve !== "function") throw new TypeError("Card context adapter is required");
    const events = playback || createPlaybackAdapter({ Lampa });
    const normalizer = playbackNormalizer || createPlaybackNormalizer({ Lampa });
    let currentSession = null;
    let pending = [];
    let inFlight = null;
    let drainTimer = null;
    let lastRequestAt = 0;
    let unsubscribe = null;
    let started = false;
    let sessionSequence = 0;
    function setting(key2, fallback) {
      return storage.get(key2, fallback);
    }
    function enabled() {
      const value = setting("lampa_sync_scrobble_enabled", false);
      return value === true || value === "true";
    }
    function completionPercent() {
      const value = parseInteger(setting("lampa_sync_scrobble_completion_percent", 80));
      return value !== null && value >= 50 && value <= 100 ? value : 80;
    }
    function autoAddEnabled() {
      const value = setting("lampa_sync_auto_add_show_watching", true);
      return value !== false && value !== "false";
    }
    function log(level, event, details = {}) {
      var _a;
      const method = level === "debug" ? "debug" : level === "error" ? "error" : level === "warn" ? "warn" : "info";
      (_a = logger == null ? void 0 : logger[method]) == null ? void 0 : _a.call(logger, "scrobbling." + event, details);
    }
    function readSessionCardContext(session) {
      var _a, _b, _c;
      const card = ((_a = session == null ? void 0 : session.activity) == null ? void 0 : _a.movie) || ((_b = session == null ? void 0 : session.activity) == null ? void 0 : _b.card) || ((_c = session == null ? void 0 : session.playdata) == null ? void 0 : _c.card) || (session == null ? void 0 : session.playdata);
      return card ? cardContext.resolve(card) : { state: "unknown", catalog: "unknown" };
    }
    function createSession(event) {
      var _a, _b, _c, _d, _e, _f, _g, _h;
      sessionSequence += 1;
      currentSession = {
        id: "p" + now().toString(36) + sessionSequence.toString(36),
        startedAt: now(),
        playdata: event.playdata || event.data || null,
        activity: event.activity || null,
        latestVideoState: null,
        simklItem: null,
        scrobbleStarted: false,
        scrobbleActive: false,
        scrobbleFinalized: false,
        metadataWarned: false,
        lastPlayEventAt: 0,
        lastAction: null,
        showWatchingCheckStarted: false,
        playbackStarted: false
      };
      const context = readSessionCardContext(currentSession);
      log("info", "session_started", {
        sessionId: currentSession.id,
        catalog: context.catalog || "unknown",
        mediaFormat: String(
          ((_d = ((_a = currentSession.activity) == null ? void 0 : _a.movie) || ((_b = currentSession.activity) == null ? void 0 : _b.card) || ((_c = currentSession.playdata) == null ? void 0 : _c.card) || currentSession.playdata) == null ? void 0 : _d.media_type) || ((_h = ((_e = currentSession.activity) == null ? void 0 : _e.movie) || ((_f = currentSession.activity) == null ? void 0 : _f.card) || ((_g = currentSession.playdata) == null ? void 0 : _g.card) || currentSession.playdata) == null ? void 0 : _h.type) || "unknown"
        )
      });
      log("debug", "session_input", {
        sessionId: currentSession.id,
        playdata: debugSnapshot(currentSession.playdata),
        activity: debugSnapshot(currentSession.activity)
      });
    }
    function rememberVideoState(eventName, details) {
      if (!currentSession || !isObject4(details)) return;
      const currentTime = details.currentTime;
      const duration = details.videoDuration;
      const readyState = details.readyState;
      if (typeof currentTime !== "number" || !Number.isFinite(currentTime) || currentTime < 0 || typeof duration !== "number" || !Number.isFinite(duration) || duration <= 0 || typeof readyState !== "number" || readyState < VIDEO_EVENT_MIN_READY_STATE) return;
      const state = {
        event: eventName,
        observedAt: now(),
        currentTime,
        videoDuration: duration,
        percent: Math.round(currentTime / duration * 1e4) / 100
      };
      for (const key2 of ["paused", "ended", "seeking", "readyState", "networkState"]) {
        if (typeof details[key2] === "boolean" || typeof details[key2] === "number") state[key2] = details[key2];
      }
      currentSession.latestVideoState = state;
    }
    function findPending(sessionId) {
      return pending.find((item) => item.session.id === sessionId) || null;
    }
    function hasQueued(sessionId) {
      return Boolean(findPending(sessionId) || inFlight && inFlight.session.id === sessionId);
    }
    function scheduleDrain() {
      if (inFlight || !pending.length) return;
      if (drainTimer !== null) clearTimer(drainTimer);
      drainTimer = null;
      let nextAllowedAt = lastRequestAt ? lastRequestAt + SCROBBLE_MIN_INTERVAL_MS : now();
      const item = pending[0];
      if (item.action === "start") {
        nextAllowedAt = Math.max(nextAllowedAt, item.queuedAt + START_SETTLE_MS);
      }
      drainTimer = setTimer(() => {
        drainTimer = null;
        drain();
      }, Math.max(0, nextAllowedAt - now()));
    }
    function upsertPending(item, front = false) {
      const existing = findPending(item.session.id);
      if (existing) {
        existing.action = item.action;
        existing.progress = item.progress;
        existing.queuedAt = now();
        existing.retryCount = item.retryCount;
        return existing;
      }
      if (front) pending.unshift(item);
      else pending.push(item);
      return item;
    }
    async function drain() {
      if (inFlight || !pending.length) return;
      const item = pending.shift();
      inFlight = item;
      const body = JSON.parse(JSON.stringify(item.session.simklItem));
      body.progress = Math.max(0, Math.min(100, Math.round(item.progress * 100) / 100));
      const minProgress = item.action === "pause" ? "" : "?min_progress=" + completionPercent();
      const path = "/scrobble/" + item.action + minProgress;
      log("debug", "simkl_request", {
        sessionId: item.session.id,
        method: "POST",
        path,
        body: debugSnapshot(body)
      });
      let stopConfirmed = false;
      let stopResponse = null;
      try {
        const response = await provider.request("POST", path, body, {
          deduplicate: false,
          onDispatch: () => {
            lastRequestAt = now();
          }
        });
        item.session.lastAction = item.action;
        if (item.action === "stop") {
          stopConfirmed = true;
          stopResponse = response;
        }
        log("info", item.action, {
          sessionId: item.session.id,
          progress: body.progress,
          responseAction: (response == null ? void 0 : response.action) || item.action,
          responseId: response == null ? void 0 : response.id
        });
        log("debug", "simkl_response", {
          sessionId: item.session.id,
          action: item.action,
          response: debugSnapshot(response)
        });
      } catch (error) {
        if (item.action === "stop" && Number(error.status) === 409) {
          item.session.lastAction = "stop";
          stopConfirmed = true;
          log("info", "already_finalized", { sessionId: item.session.id, progress: body.progress });
        } else {
          const rateLimited = Number(error.status) === 400 && /rate.?limit/i.test(String(error.apiCode || error.message || ""));
          if (rateLimited && item.retryCount < 1) {
            const latest = item.followUp || item;
            latest.followUp = null;
            latest.retryCount = item.retryCount + 1;
            upsertPending(latest, true);
            log("warn", "rate_limited_retry_queued", { sessionId: latest.session.id, action: latest.action });
          } else {
            log("warn", "failed", {
              sessionId: item.session.id,
              action: item.action,
              progress: item.progress,
              status: Number(error.status) || 0,
              code: String(error.apiCode || error.code || ""),
              message: String(error.message || "unknown").slice(0, 180)
            });
          }
        }
      } finally {
        if (item.followUp) upsertPending(item.followUp, false);
        inFlight = null;
        scheduleDrain();
      }
      if (stopConfirmed && typeof onScrobbleStop === "function") {
        try {
          await onScrobbleStop({ progress: body.progress, response: stopResponse });
        } catch (error) {
          log("warn", "watchlist_refresh_after_stop_failed", {
            status: Number(error == null ? void 0 : error.status) || 0,
            code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""),
            message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
          });
        }
      }
    }
    function enqueue(session, action, progress) {
      if (!(session == null ? void 0 : session.simklItem)) return;
      const item = {
        session,
        action,
        progress: Math.max(0, Math.min(100, Math.round(progress * 100) / 100)),
        queuedAt: now(),
        retryCount: 0
      };
      const queued = findPending(session.id);
      if (queued) {
        queued.action = item.action;
        queued.progress = item.progress;
        queued.queuedAt = item.queuedAt;
      } else if (inFlight && inFlight.session.id === session.id) {
        if (!inFlight.followUp) inFlight.followUp = item;
        else {
          inFlight.followUp.action = item.action;
          inFlight.followUp.progress = item.progress;
          inFlight.followUp.queuedAt = item.queuedAt;
        }
      } else {
        pending.push(item);
      }
      log("debug", "queued", {
        sessionId: session.id,
        action,
        progress: item.progress,
        pendingCount: pending.length
      });
      scheduleDrain();
    }
    async function ensureShowWatching(session, showOverride = null) {
      var _a, _b, _c;
      const show = showOverride || (session == null ? void 0 : session.showIdentity) || ((_a = session == null ? void 0 : session.simklItem) == null ? void 0 : _a.show);
      if (!show || !hasExternalIds(show.ids)) return false;
      try {
        let items;
        if (library && typeof library.getCollections === "function") {
          const collections = await library.getCollections(["shows", "anime"]);
          items = [...collections.shows || [], ...collections.anime || []];
        } else {
          const data = await provider.getAllItems("shows", { cacheTtlMs: 2e4 });
          items = data === null ? [] : data == null ? void 0 : data.shows;
        }
        if (!Array.isArray(items)) throw new Error("Simkl returned an invalid shows/anime library response");
        const exists = items.some((entry) => {
          const media = (entry == null ? void 0 : entry.show) || (entry == null ? void 0 : entry.anime) || (entry == null ? void 0 : entry.movie);
          return isObject4(media) && showIdsMatch(show.ids, media.ids || entry.ids);
        });
        if (exists) {
          log("info", "auto_add_show_already_in_library", { sessionId: session.id });
          return false;
        }
        const result = await provider.request("POST", "/sync/add-to-list", {
          shows: [{ ids: show.ids, to: "watching" }]
        }, { deduplicate: false });
        (_b = library == null ? void 0 : library.invalidate) == null ? void 0 : _b.call(library);
        log("info", "auto_add_show_added", { sessionId: session.id, added: Boolean((_c = result == null ? void 0 : result.added) == null ? void 0 : _c.shows) });
        return true;
      } catch (error) {
        log("warn", "auto_add_show_failed", {
          sessionId: session.id,
          status: Number(error.status) || 0,
          code: String(error.apiCode || error.code || ""),
          message: String(error.message || "unknown").slice(0, 180)
        });
        return false;
      }
    }
    function maybeAddShowToWatching(session) {
      if (!session || !autoAddEnabled() || session.showWatchingCheckStarted) return;
      const metadata = buildPlaybackMetadata(session, cardContext, normalizer);
      const show = metadata == null ? void 0 : metadata.show;
      if (!show || !hasExternalIds(show.ids)) return;
      session.showIdentity = show;
      session.showWatchingCheckStarted = true;
      void ensureShowWatching(session, show);
    }
    function finalize(session, state, reason) {
      if (!session || session.scrobbleFinalized) return;
      session.scrobbleFinalized = true;
      session.scrobbleActive = false;
      if (!session.scrobbleStarted || !session.simklItem) return;
      let progress = progressFromState(state || session.latestVideoState);
      if ((state == null ? void 0 : state.ended) === true) progress = 100;
      if (session.lastAction === "pause" && progress < completionPercent() && !hasQueued(session.id)) {
        log("info", "finalize_already_paused", {
          sessionId: session.id,
          progress,
          reason: reason || "player.destroy"
        });
        return;
      }
      enqueue(session, "stop", progress);
      log("info", "finalize_queued", { sessionId: session.id, progress, reason });
    }
    function handleVideoEvent(eventName, details) {
      var _a, _b;
      const session = currentSession;
      if (!session || session.scrobbleFinalized) {
        log("debug", "video_event_ignored", { eventName, reason: !session ? "no_current_session" : "session_finalized" });
        return;
      }
      const connected = typeof provider.isConnected !== "function" || provider.isConnected();
      if (!connected) {
        log("debug", "video_event_ignored", { eventName, reason: "provider_disconnected" });
        return;
      }
      if (eventName === "play") {
        session.playbackStarted = true;
        maybeAddShowToWatching(session);
      }
      const scrobblingEnabled = enabled();
      if (!scrobblingEnabled) {
        if (eventName === "play") log("debug", "scrobbling_disabled", {
          sessionId: session.id,
          setting: setting("lampa_sync_scrobble_enabled", false)
        });
        return;
      }
      const progress = progressFromState(session.latestVideoState);
      if (eventName === "play") {
        if (session.scrobbleActive) return;
        let metadata = null;
        if (!session.simklItem) {
          metadata = buildPlaybackMetadata(session, cardContext, normalizer);
          const context = readSessionCardContext(session);
          log("debug", "metadata_resolved", {
            sessionId: session.id,
            context: debugSnapshot(context),
            metadata: metadata ? {
              title: metadata.title,
              ids: debugSnapshot(metadata.ids),
              year: metadata.year,
              catalog: context.catalog || ((_a = metadata.card) == null ? void 0 : _a.lampa_sync_catalog) || ((_b = metadata.card) == null ? void 0 : _b.catalog) || "unknown",
              mediaType: metadata.mediaType,
              season: metadata.season,
              episode: metadata.episode,
              isSeries: metadata.isSeries,
              isAnime: metadata.isAnime,
              fields: debugSnapshot(metadata.fields),
              card: debugSnapshot(metadata.card)
            } : null
          });
          session.simklItem = buildSimklItem(session, metadata);
          log("debug", "simkl_item_prepared", { sessionId: session.id, item: debugSnapshot(session.simklItem) });
        }
        if (!session.simklItem) {
          if (!session.metadataWarned) {
            session.metadataWarned = true;
            const context = readSessionCardContext(session);
            log("warn", "skipped_missing_metadata", {
              sessionId: session.id,
              catalog: context.catalog || "unknown",
              reason: context.state === "ambiguous" ? "ambiguous_lampa_catalog_context" : (metadata == null ? void 0 : metadata.coordinateReason) || "insufficient_media_metadata_or_episode_coordinates"
            });
          }
          return;
        }
        session.scrobbleStarted = true;
        session.scrobbleActive = true;
        session.lastPlayEventAt = now();
        enqueue(session, "start", progress);
        return;
      }
      if (eventName === "pause") {
        if (!session.scrobbleStarted || !session.scrobbleActive) return;
        if (now() - session.lastPlayEventAt < STARTUP_PAUSE_IGNORE_MS && progress < 1) {
          session.scrobbleActive = false;
          log("debug", "startup_pause_ignored", { sessionId: session.id, progress });
          return;
        }
        session.scrobbleActive = false;
        enqueue(session, "pause", progress);
        return;
      }
      if (eventName === "ended") {
        const validEnd = isObject4(details) && typeof details.readyState === "number" && details.readyState >= VIDEO_EVENT_MIN_READY_STATE && typeof details.videoDuration === "number" && details.videoDuration > 0 && (details.ended === true || progress >= 99.9);
        if (validEnd) finalize(session, { ended: true }, "video.ended");
      }
    }
    function onPlaybackEvent(event) {
      if ([
        "player:start",
        "player:ready",
        "player:destroy",
        "player:close",
        "player:external",
        "video:play",
        "video:pause",
        "video:ended",
        "video:error"
      ].includes(event == null ? void 0 : event.type)) {
        log("debug", "lampa_event", { type: event.type, payload: debugSnapshot(event) });
      }
      switch (event.type) {
        case "player:start":
          if (currentSession) finalize(currentSession, currentSession.latestVideoState, "player.replaced");
          createSession(event);
          break;
        case "player:ready":
          if (currentSession) {
            currentSession.playdata = event.playdata || currentSession.playdata;
            currentSession.activity = event.activity || currentSession.activity;
            if (currentSession.playbackStarted) {
              handleVideoEvent("play", currentSession.latestVideoState);
            }
          }
          break;
        case "video:play":
        case "video:pause":
        case "video:timeupdate":
        case "video:seeking":
        case "video:seeked":
        case "video:ended":
        case "video:error":
        case "video:loadeddata":
        case "video:canplay": {
          const name = event.type.slice("video:".length);
          rememberVideoState(name, event.details);
          handleVideoEvent(name, event.details);
          break;
        }
        case "player:destroy":
          if (currentSession) finalize(currentSession, currentSession.latestVideoState, "player.destroy");
          currentSession = null;
          break;
        case "player:close":
          if (currentSession) finalize(currentSession, currentSession.latestVideoState, "player.close");
          currentSession = null;
          break;
        case "player:external":
          if (currentSession) finalize(currentSession, currentSession.latestVideoState, "player.external");
          currentSession = null;
          break;
      }
    }
    function start() {
      if (started) return;
      started = true;
      normalizer.start();
      unsubscribe = events.onEvent(onPlaybackEvent);
      events.start();
      log("info", "feature_started", {
        completionPercent: completionPercent(),
        autoAddShowToWatching: autoAddEnabled(),
        scrobblingEnabled: enabled()
      });
    }
    function stop() {
      if (!started) return;
      if (currentSession) finalize(currentSession, currentSession.latestVideoState, "runtime.stop");
      currentSession = null;
      events.stop();
      normalizer.stop();
      if (unsubscribe) unsubscribe();
      unsubscribe = null;
      started = false;
      if (drainTimer !== null) clearTimer(drainTimer);
      drainTimer = null;
    }
    function cancelPending() {
      if (drainTimer !== null) clearTimer(drainTimer);
      drainTimer = null;
      pending = [];
    }
    return Object.freeze({
      id: "scrobbling",
      start,
      stop,
      cancelPending,
      getState: () => ({
        started,
        hasCurrentSession: Boolean(currentSession),
        pendingCount: pending.length,
        requestInFlight: Boolean(inFlight),
        lastRequestAt
      })
    });
  }

  // src/providers/simkl/identity.js
  function simklEntryIdentity(entry, collection) {
    var _a, _b;
    const media = collection === "movies" ? entry == null ? void 0 : entry.movie : (entry == null ? void 0 : entry.show) || (entry == null ? void 0 : entry.anime) || (entry == null ? void 0 : entry.movie);
    const ids = (media == null ? void 0 : media.ids) || (entry == null ? void 0 : entry.ids) || {};
    const simklId = (_b = (_a = ids.simkl) != null ? _a : ids.simkl_id) != null ? _b : null;
    return {
      provider: { id: simklId === null ? null : String(simklId), collection },
      externalIds: Object.fromEntries(
        Object.entries(ids).filter(([key2, value]) => key2 !== "simkl" && key2 !== "simkl_id" && value !== null && typeof value !== "undefined").map(([key2, value]) => [key2.toLowerCase(), String(value)])
      ),
      title: (media == null ? void 0 : media.title) || (media == null ? void 0 : media.name) || "",
      year: Number.parseInt(media == null ? void 0 : media.year, 10) || null,
      runtime: Number.parseFloat((media == null ? void 0 : media.runtime) || (media == null ? void 0 : media.duration) || "") || null,
      mediaFormat: collection === "movies" || collection === "anime" && String((entry == null ? void 0 : entry.anime_type) || "").toLowerCase() === "movie" ? "movie" : "tv",
      animeType: collection === "anime" ? (entry == null ? void 0 : entry.anime_type) || (media == null ? void 0 : media.anime_type) || null : null,
      status: (entry == null ? void 0 : entry.status) || null
    };
  }

  // src/providers/simkl/library-repository.js
  var COLLECTIONS = ["shows", "movies", "anime"];
  var STATUS_BUCKETS = ["watching", "plantowatch", "hold", "completed", "dropped"];
  function isObject5(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function snapshotBlock(collection) {
    return collection === "shows" ? "tv_shows" : collection;
  }
  function simklEntryCollection(entry) {
    if (!isObject5(entry)) return "";
    if (entry.movie) return "movies";
    if (entry.show && entry.anime_type) return "anime";
    if (entry.show) return "shows";
    if (entry.anime) return "anime";
    return "";
  }
  function mergeBySimklId(previous, delta, collectionHint = "") {
    const rows2 = /* @__PURE__ */ new Map();
    for (const entry of Array.isArray(previous) ? previous : []) {
      const collection = collectionHint || simklEntryCollection(entry);
      const id = simklEntryIdentity(entry, collection).provider.id;
      if (id) rows2.set(id, entry);
    }
    for (const entry of Array.isArray(delta) ? delta : []) {
      const collection = collectionHint || simklEntryCollection(entry);
      const id = simklEntryIdentity(entry, collection).provider.id;
      if (id) rows2.set(id, entry);
    }
    return [...rows2.values()];
  }
  function activityChanged(current, previous, keys) {
    return keys.some((key2) => ((current == null ? void 0 : current[key2]) || null) !== ((previous == null ? void 0 : previous[key2]) || null));
  }
  function normalizeRows(response, collection) {
    const value = response === null ? null : response == null ? void 0 : response[collection];
    if (value === null || typeof value === "undefined") return [];
    if (!Array.isArray(value)) throw new Error("Simkl returned an invalid " + collection + " library response");
    return value;
  }
  function normalizeSnapshot(activities, collection) {
    const value = activities == null ? void 0 : activities[snapshotBlock(collection)];
    return isObject5(value) ? value : {};
  }
  function createSimklLibraryRepository({
    provider,
    storage,
    now = () => Date.now(),
    activitiesTtlMs = 2e4
  } = {}) {
    if (!provider || typeof provider.request !== "function" || typeof provider.getAccountId !== "function") {
      throw new TypeError("Simkl provider adapter is required");
    }
    if (!storage || typeof storage.get !== "function" || typeof storage.set !== "function") {
      throw new TypeError("Storage adapter is required");
    }
    const cacheKey = "lampa_sync_watchlist_cache_v1";
    const inFlight = /* @__PURE__ */ new Map();
    const activitiesByAccount = /* @__PURE__ */ new Map();
    const activitiesInFlight = /* @__PURE__ */ new Map();
    function accountId() {
      const value = String(provider.getAccountId() || "");
      if (!value) throw new Error("Simkl account is not available");
      return value;
    }
    function assertAccount(expected) {
      if (accountId() !== expected) {
        const error = new Error("Simkl account changed while a library request was in flight");
        error.code = "ACCOUNT_CONTEXT_CHANGED";
        throw error;
      }
    }
    async function enrichIdentityCandidates(collection, entries, targetIdentity) {
      if (!COLLECTIONS.includes(collection) || !Array.isArray(entries) || !targetIdentity) return entries;
      if (collection === "anime") {
        const targetYear = Number.parseInt(targetIdentity.year, 10) || null;
        const targetIds = targetIdentity.externalIds || targetIdentity.ids || {};
        if (!targetYear) return entries;
        const candidates = entries.map((entry) => ({
          entry,
          identity: simklEntryIdentity(entry, collection)
        })).filter(({ identity }) => {
          if (identity.animeType || !identity.provider.id || identity.year !== targetYear) return false;
          const ids = identity.externalIds || {};
          return Object.entries(targetIds).some(([namespace, value]) => {
            const key2 = String(namespace).toLowerCase();
            if (key2 === "simkl" || key2 === "simkl_id" || value === null || typeof value === "undefined" || value === "") return false;
            const candidateValue = ids[key2];
            return candidateValue !== null && typeof candidateValue !== "undefined" && candidateValue !== "" && String(value).toLowerCase() === String(candidateValue).toLowerCase();
          });
        });
        if (!candidates.length) return entries;
        const expectedAccountId2 = accountId();
        const animeTypeByEntry = /* @__PURE__ */ new Map();
        for (const { entry, identity } of candidates) {
          const simklId = identity.provider.id;
          try {
            const detail = await provider.request("GET", "/anime/" + encodeURIComponent(simklId), null, {
              cacheKey: "media-detail:anime:" + simklId,
              cacheTtlMs: 30 * 24 * 60 * 60 * 1e3,
              retryReadOnce: true
            });
            assertAccount(expectedAccountId2);
            const media = (detail == null ? void 0 : detail.anime) || (detail == null ? void 0 : detail.show) || (detail == null ? void 0 : detail.movie) || detail;
            const animeType = String((media == null ? void 0 : media.anime_type) || (detail == null ? void 0 : detail.anime_type) || "").trim().toLowerCase();
            if (animeType) animeTypeByEntry.set(entry, animeType);
          } catch (error) {
            if ((error == null ? void 0 : error.code) === "ACCOUNT_CONTEXT_CHANGED") throw error;
            if (Number(error == null ? void 0 : error.status) === 429 || (error == null ? void 0 : error.apiCode) === "user_limit_exceeded" || (error == null ? void 0 : error.apiCode) === "RATE_LIMIT" || (error == null ? void 0 : error.code) === "RATE_LIMITED") {
              throw error;
            }
            if (Number(error == null ? void 0 : error.status) !== 404) throw error;
          }
        }
        if (!animeTypeByEntry.size) return entries;
        return entries.map((entry) => {
          const animeType = animeTypeByEntry.get(entry);
          return animeType ? { ...entry, anime_type: animeType } : entry;
        });
      }
      const format = String(targetIdentity.mediaFormat || (collection === "movies" ? "movie" : "")).toLowerCase();
      if (format !== "movie" && format !== "film") return entries;
      const pairs = entries.map((entry) => {
        const identity = simklEntryIdentity(entry, collection);
        return { entry, identity, comparable: { ...identity, provider: { id: null, collection } } };
      }).filter((pair) => pair.identity.provider.id);
      const externalTarget = { ...targetIdentity, provider: { id: null, collection } };
      const match = resolveMediaIdentity(externalTarget, pairs.map((pair) => pair.comparable));
      if (match.state !== "ambiguous") return entries;
      const ambiguous = new Set(match.candidates);
      const expectedAccountId = accountId();
      const details = await Promise.all(pairs.map(async ({ entry, identity, comparable }) => {
        if (!ambiguous.has(comparable) || identity.runtime) return null;
        const simklId = identity.provider.id;
        const endpoint = collection === "movies" ? "movies" : collection === "shows" ? "tv" : "anime";
        try {
          const detail = await provider.request("GET", "/" + endpoint + "/" + encodeURIComponent(simklId), null, {
            cacheKey: "media-detail:" + collection + ":" + simklId,
            cacheTtlMs: 30 * 24 * 60 * 60 * 1e3,
            retryReadOnce: true
          });
          assertAccount(expectedAccountId);
          const media = (detail == null ? void 0 : detail.movie) || (detail == null ? void 0 : detail.show) || (detail == null ? void 0 : detail.anime) || detail;
          const runtime = Number.parseFloat((media == null ? void 0 : media.runtime) || (media == null ? void 0 : media.duration) || "");
          if (!Number.isFinite(runtime) || runtime <= 0) return null;
          return { entry, runtime };
        } catch (error) {
          if ((error == null ? void 0 : error.code) === "ACCOUNT_CONTEXT_CHANGED") throw error;
          return null;
        }
      }));
      const runtimeByEntry = new Map(details.filter(Boolean).map((item) => [item.entry, item.runtime]));
      if (!runtimeByEntry.size) return entries;
      return entries.map((entry) => {
        const runtime = runtimeByEntry.get(entry);
        if (!runtime) return entry;
        const key2 = entry.movie ? "movie" : entry.show ? "show" : entry.anime ? "anime" : "";
        if (!key2) return entry;
        return { ...entry, [key2]: { ...entry[key2], runtime } };
      });
    }
    function readCache() {
      const id = accountId();
      const raw = storage.get(cacheKey, {});
      if (isObject5(raw) && String(raw.account_id || "") === id) {
        for (const collection of COLLECTIONS) {
          if (!Array.isArray(raw[collection])) raw[collection] = [];
        }
        return raw;
      }
      return { account_id: id, movies: [], shows: [], anime: [], activity_all: null };
    }
    function writeCache(cache) {
      assertAccount(String(cache.account_id));
      storage.set(cacheKey, cache);
    }
    async function getActivities(force = false) {
      const id = accountId();
      const cached = activitiesByAccount.get(id);
      if (!force && cached && now() - cached.readAt < activitiesTtlMs) return cached.value;
      if (activitiesInFlight.has(id)) return activitiesInFlight.get(id);
      const task = provider.request("GET", "/sync/activities", null, {
        cacheKey: "activities",
        cacheTtlMs: force ? 0 : activitiesTtlMs,
        retryReadOnce: true
      }).then((value) => {
        if (!isObject5(value)) throw new Error("Simkl returned an invalid activities response");
        assertAccount(id);
        activitiesByAccount.set(id, { value, readAt: now() });
        return value;
      }).finally(() => {
        if (activitiesInFlight.get(id) === task) activitiesInFlight.delete(id);
      });
      activitiesInFlight.set(id, task);
      return task;
    }
    function applySnapshot(cache, activities, collection) {
      cache[snapshotKey(collection)] = normalizeSnapshot(activities, collection);
      cache.activity_all = (activities == null ? void 0 : activities.all) || cache.activity_all || null;
    }
    function snapshotKey(collection) {
      return collection === "shows" ? "activity_tv_shows" : "activity_" + collection;
    }
    async function loadFullCollection(collection, cache, activities, expectedAccountId = accountId()) {
      const response = await provider.getAllItems(collection);
      assertAccount(expectedAccountId);
      cache[collection] = normalizeRows(response, collection);
      applySnapshot(cache, activities, collection);
      writeCache(cache);
      return cache[collection];
    }
    async function loadFullCollections(collections, cache, activities, expectedAccountId) {
      const response = await provider.request("GET", "/sync/all-items", null, {
        cacheKey: null,
        retryReadOnce: true
      });
      assertAccount(expectedAccountId);
      for (const collection of collections) {
        cache[collection] = normalizeRows(response, collection);
        applySnapshot(cache, activities, collection);
      }
      cache.activity_all = (activities == null ? void 0 : activities.all) || cache.activity_all || null;
      writeCache(cache);
      return Object.fromEntries(collections.map((collection) => [collection, cache[collection]]));
    }
    function oldestKnownActivity(cache, collections) {
      const timestamps = collections.map((collection) => {
        var _a;
        return (_a = cache[snapshotKey(collection)]) == null ? void 0 : _a.all;
      }).filter((value) => typeof value === "string" && value.length > 0);
      if (!timestamps.length) return null;
      return timestamps.sort((left, right) => {
        const a = Date.parse(left);
        const b = Date.parse(right);
        if (Number.isFinite(a) && Number.isFinite(b)) return a - b;
        return left.localeCompare(right);
      })[0];
    }
    async function loadDeltaCollections(collections, cache, activities, expectedAccountId) {
      let statusChanged = false;
      let removedChanged = false;
      for (const collection of collections) {
        const current = normalizeSnapshot(activities, collection);
        const previous = cache[snapshotKey(collection)];
        if (!isObject5(previous)) {
          return loadFullCollections(collections, cache, activities, expectedAccountId);
        }
        if (activityChanged(current, previous, STATUS_BUCKETS)) statusChanged = true;
        if ((current.removed_from_list || null) !== (previous.removed_from_list || null)) removedChanged = true;
      }
      if (statusChanged) {
        const previousAll = cache.activity_all || oldestKnownActivity(cache, collections);
        const basePath = collections.length === 1 ? "/sync/all-items/" + collections[0] : "/sync/all-items";
        const path = basePath + (previousAll ? "?date_from=" + encodeURIComponent(previousAll) : "");
        const response = await provider.request("GET", path, null, {
          cacheKey: null,
          retryReadOnce: true
        });
        assertAccount(expectedAccountId);
        for (const collection of collections) {
          cache[collection] = mergeBySimklId(cache[collection], normalizeRows(response, collection), collection);
        }
      }
      if (removedChanged) {
        const basePath = collections.length === 1 ? "/sync/all-items/" + collections[0] : "/sync/all-items";
        const response = await provider.request("GET", basePath + "?extended=simkl_ids_only", null, {
          cacheKey: null,
          retryReadOnce: true
        });
        assertAccount(expectedAccountId);
        for (const collection of collections) {
          const ids = new Set(normalizeRows(response, collection).map((entry) => simklEntryIdentity(entry, collection).provider.id).filter(Boolean));
          cache[collection] = cache[collection].filter((entry) => ids.has(simklEntryIdentity(entry, collection).provider.id));
        }
      }
      for (const collection of collections) applySnapshot(cache, activities, collection);
      cache.activity_all = (activities == null ? void 0 : activities.all) || cache.activity_all || null;
      writeCache(cache);
      return Object.fromEntries(collections.map((collection) => [collection, cache[collection]]));
    }
    async function getCollection(collection, { forceFull = false, refreshActivities = false, activitiesSnapshot = null } = {}) {
      if (!COLLECTIONS.includes(collection)) throw new TypeError("Unknown Simkl collection");
      const id = accountId();
      const key2 = id + ":" + collection;
      if (inFlight.has(key2)) return inFlight.get(key2);
      const task = (async () => {
        const cache = readCache();
        const activities = activitiesSnapshot || await getActivities(forceFull || refreshActivities);
        assertAccount(id);
        if (forceFull || !isObject5(cache[snapshotKey(collection)])) {
          return loadFullCollection(collection, cache, activities, id);
        }
        const result = await loadDeltaCollections([collection], cache, activities, id);
        return result[collection];
      })();
      inFlight.set(key2, task);
      try {
        return await task;
      } finally {
        if (inFlight.get(key2) === task) inFlight.delete(key2);
      }
    }
    async function getCollections(collections = COLLECTIONS, options = {}) {
      const unique = [...new Set(collections)];
      if (!unique.length) return {};
      if (unique.some((collection) => !COLLECTIONS.includes(collection))) throw new TypeError("Unknown Simkl collection");
      if (unique.length === 1) {
        return { [unique[0]]: await getCollection(unique[0], options) };
      }
      const id = accountId();
      const key2 = id + ":bulk:" + unique.slice().sort().join(",");
      if (inFlight.has(key2)) return inFlight.get(key2);
      const task = (async () => {
        const cache = readCache();
        const activities = options.activitiesSnapshot || await getActivities(Boolean(options.forceFull || options.refreshActivities));
        assertAccount(id);
        const needsFull = Boolean(options.forceFull) || unique.some((collection) => !isObject5(cache[snapshotKey(collection)]) || !Array.isArray(cache[collection]));
        if (needsFull) {
          return loadFullCollections(unique, cache, activities, id);
        }
        return loadDeltaCollections(unique, cache, activities, id);
      })();
      inFlight.set(key2, task);
      try {
        return await task;
      } finally {
        if (inFlight.get(key2) === task) inFlight.delete(key2);
      }
    }
    function getCachedCollections() {
      const cache = readCache();
      return { movies: cache.movies, shows: cache.shows, anime: cache.anime };
    }
    function invalidate(collection = null) {
      var _a, _b;
      if (collection && !COLLECTIONS.includes(collection)) throw new TypeError("Unknown Simkl collection");
      const id = accountId();
      activitiesByAccount.delete(id);
      (_a = provider.invalidateCache) == null ? void 0 : _a.call(provider, collection ? "all-items:" + collection : null);
      (_b = provider.invalidateCache) == null ? void 0 : _b.call(provider, "activities");
      const cache = readCache();
      cache.activity_all = null;
      if (collection) {
        cache[collection] = [];
        delete cache[snapshotKey(collection)];
      } else {
        for (const type of COLLECTIONS) {
          cache[type] = [];
          delete cache[snapshotKey(type)];
        }
      }
      writeCache(cache);
    }
    return Object.freeze({
      collections: Object.freeze(COLLECTIONS.slice()),
      getCollection,
      getCollections,
      getActivities,
      getCachedCollections,
      enrichIdentityCandidates,
      invalidate,
      getAccountId: accountId
    });
  }

  // src/features/watchlist/watchlist-service.js
  var COLLECTION_BY_CATALOG = Object.freeze({ anime: "anime", movies: "movies", shows: "shows" });
  var COLLECTIONS2 = ["movies", "shows", "anime"];
  function isObject6(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function canonicalSimklId(ids) {
    var _a, _b;
    const value = (_b = (_a = ids == null ? void 0 : ids.simkl) != null ? _a : ids == null ? void 0 : ids.simkl_id) != null ? _b : null;
    return value === null || typeof value === "undefined" || value === "" ? "" : String(value);
  }
  function mediaFromEntry(entry) {
    return (entry == null ? void 0 : entry.movie) || (entry == null ? void 0 : entry.show) || (entry == null ? void 0 : entry.anime) || null;
  }
  function externalKey(ids) {
    return Object.keys(ids || {}).sort().filter((key2) => ids[key2] !== null && typeof ids[key2] !== "undefined" && ids[key2] !== "").map((key2) => key2 + ":" + String(ids[key2])).join("|");
  }
  function collectionFromMediaFormat(value) {
    const format = String(value || "").toLowerCase().replace(/[\s_-]+/g, "");
    if (["movie", "movies", "film", "films"].includes(format)) return "movies";
    if (["tv", "show", "shows", "series", "tvshow", "tvshows"].includes(format)) return "shows";
    return null;
  }
  function collectionsForStatusRead(mediaFormat, catalogHint) {
    const formatCollection = collectionFromMediaFormat(mediaFormat);
    if (formatCollection === "shows") return ["shows", "anime"];
    if (formatCollection === "movies") return ["movies", "anime"];
    const hintedCollection = COLLECTION_BY_CATALOG[catalogHint] || null;
    return hintedCollection ? [hintedCollection] : COLLECTIONS2;
  }
  function lampaFavoriteCollection(card) {
    return collectionFromMediaFormat(card.mediaFormat) || "unknown";
  }
  function candidateIdentity(entry, collection) {
    const media = mediaFromEntry(entry);
    if (!media) return null;
    return {
      provider: { id: canonicalSimklId(media.ids || {}) || null, collection },
      externalIds: Object.fromEntries(Object.entries(media.ids || {}).filter(([key2, value]) => key2 !== "simkl" && key2 !== "simkl_id" && value !== null && typeof value !== "undefined" && value !== "").map(([key2, value]) => [key2.toLowerCase(), String(value)])),
      title: media.title || media.name || "",
      year: Number.parseInt(media.year, 10) || null,
      runtime: Number.parseFloat(media.runtime || media.duration || "") || null,
      mediaFormat: collection === "movies" || collection === "anime" && String((entry == null ? void 0 : entry.anime_type) || "").toLowerCase() === "movie" ? "movie" : "tv",
      animeType: collection === "anime" ? (entry == null ? void 0 : entry.anime_type) || (media == null ? void 0 : media.anime_type) || null : null,
      status: entry.status || null
    };
  }
  function normalizedTarget(normalized, collection) {
    var _a;
    return {
      provider: { id: canonicalSimklId(normalized.ids) || null, collection },
      externalIds: Object.fromEntries(Object.entries(normalized.ids || {}).filter(([key2, value]) => key2 !== "simkl" && key2 !== "simkl_id" && value !== null && typeof value !== "undefined" && value !== "").map(([key2, value]) => [key2.toLowerCase(), String(value)])),
      title: normalized.title,
      year: normalized.year || null,
      runtime: normalized.runtime || null,
      mediaFormat: normalized.mediaFormat || "unknown",
      animeType: collection === "anime" ? normalized.animeType || ((_a = normalized.raw) == null ? void 0 : _a.anime_type) || null : null
    };
  }
  function createWatchlistService({
    provider,
    library,
    storage,
    favorites,
    cardContext,
    statusService,
    enrichCardIdentity = null,
    logger = null
  } = {}) {
    if (!provider || typeof provider.request !== "function") throw new TypeError("Provider adapter is required");
    if (!library || typeof library.getCollections !== "function") throw new TypeError("Simkl library repository is required");
    if (!storage || typeof storage.get !== "function" || typeof storage.set !== "function") throw new TypeError("Storage adapter is required");
    if (!favorites || typeof favorites.get !== "function") throw new TypeError("Lampa Favorites adapter is required");
    if (!cardContext || typeof cardContext.resolve !== "function") throw new TypeError("Card context adapter is required");
    if (!statusService) throw new TypeError("Status service is required");
    const stateKey = "lampa_sync_watchlater_sync_v1";
    let mutationDepth = 0;
    const expectedLocalMutations = /* @__PURE__ */ new Map();
    const statusListeners = /* @__PURE__ */ new Set();
    let unsubscribeAdd = null;
    let unsubscribeRemove = null;
    function localMutationKey(method, card) {
      var _a;
      return method + ":" + String((_a = card == null ? void 0 : card.id) != null ? _a : "") + ":" + String(lampaFavoriteCollection({ mediaFormat: (card == null ? void 0 : card.media_type) || (card == null ? void 0 : card.type) }));
    }
    function markLocalMutation(method, card) {
      const now = Date.now();
      for (const [key2, expiresAt] of expectedLocalMutations) if (expiresAt <= now) expectedLocalMutations.delete(key2);
      expectedLocalMutations.set(localMutationKey(method, card), now + 2500);
    }
    function consumeLocalMutation(method, card) {
      const key2 = localMutationKey(method, card);
      const expiresAt = expectedLocalMutations.get(key2) || 0;
      expectedLocalMutations.delete(key2);
      return expiresAt > Date.now();
    }
    function log(level, event, details = {}) {
      var _a;
      (_a = logger == null ? void 0 : logger[level]) == null ? void 0 : _a.call(logger, "watchlist." + event, details);
    }
    function emitStatusChange(card, status, target) {
      const change = Object.freeze({
        card,
        status: status || null,
        collection: (target == null ? void 0 : target.collection) || null,
        target: target || null
      });
      for (const listener of statusListeners) {
        try {
          listener(change);
        } catch (error) {
          log("warn", "status_listener_failed", {
            message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 160)
          });
        }
      }
    }
    function onStatusChange(listener) {
      if (typeof listener !== "function") throw new TypeError("Status change listener must be a function");
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    }
    function getState() {
      const accountId = library.getAccountId();
      const value = storage.get(stateKey, null);
      if (isObject6(value) && String(value.account_id || "") === accountId) {
        if (!isObject6(value.links)) value.links = {};
        let legacyStateCleaned = false;
        if (Object.prototype.hasOwnProperty.call(value, "suppressed")) {
          delete value.suppressed;
          legacyStateCleaned = true;
        }
        Object.values(value.links).forEach((link) => {
          if (link && typeof link === "object" && Object.prototype.hasOwnProperty.call(link, "imported")) {
            delete link.imported;
            legacyStateCleaned = true;
          }
        });
        if (typeof value.initial_sync_completed_at !== "string") value.initial_sync_completed_at = "";
        if (legacyStateCleaned) {
          try {
            saveState(value);
          } catch (error) {
            log("warn", "legacy_local_exceptions_cleanup_failed", {
              message: String(error.message || "unknown").slice(0, 160)
            });
          }
        }
        return value;
      }
      return { account_id: accountId, links: {}, initial_sync_completed_at: "" };
    }
    function saveState(state) {
      state.account_id = library.getAccountId();
      storage.set(stateKey, state);
      const verify = storage.get(stateKey, null);
      if (!isObject6(verify) || String(verify.account_id || "") !== state.account_id) {
        throw new Error("Watch Later state verification failed");
      }
      return state;
    }
    function normalizeCard(card) {
      if (!isObject6(card)) throw new TypeError("Lampa card is missing");
      const context = cardContext.resolve(card);
      let normalized = normalizeLampaCard(card, context.state === "resolved" ? context : {});
      const localCollection = lampaFavoriteCollection(normalized);
      let linked = null;
      try {
        if (provider.getAccountId() && card.id !== null && typeof card.id !== "undefined") {
          const matchingLinks = Object.values(getState().links).filter((link) => link && String(link.lampa_id) === String(card.id) && (!link.lampa_collection || localCollection === "unknown" || link.lampa_collection === localCollection));
          linked = matchingLinks.length === 1 ? matchingLinks[0] : null;
        }
      } catch {
      }
      let catalog = context.state === "resolved" ? context.catalog : normalized.catalog;
      let collection = COLLECTION_BY_CATALOG[catalog] || null;
      if (linked) {
        catalog = linked.catalog || catalog;
        collection = linked.collection || collection;
        normalized = {
          ...normalized,
          catalog,
          ids: { ...normalized.ids || {}, ...linked.ids || {} },
          year: normalized.year || linked.year || null,
          title: normalized.title || linked.title || "",
          runtime: normalized.runtime || linked.runtime || null
        };
      } else if (!collection) {
        const ids = normalized.ids || {};
        if (ids.mal || ids.anidb || ids.anilist || ids.kitsu || ids.animeplanet || ids.anisearch || normalized.catalog === "anime") {
          collection = "anime";
          normalized = { ...normalized, catalog: "anime" };
        }
      }
      return { normalized, context, collection, linked };
    }
    function resolveCandidate(target, collection, rows2) {
      const candidates = [];
      for (const entry of Array.isArray(rows2) ? rows2 : []) {
        const identity = candidateIdentity(entry, collection);
        if (identity) candidates.push({ identity, entry });
      }
      const result = resolveMediaIdentity(target, candidates.map((item) => item.identity));
      if (result.state === "resolved") {
        const found = candidates.find((item) => item.identity === result.candidate);
        return { state: "resolved", collection, identity: found.identity, entry: found.entry };
      }
      return result;
    }
    async function resolveCard(card, { load = true } = {}) {
      let { normalized, context, collection: hint } = normalizeCard(card);
      const collections = collectionsForStatusRead(normalized.mediaFormat, hint);
      const itemsByCollection = load ? await library.getCollections(collections) : library.getCachedCollections();
      const matches = [];
      const ambiguous = [];
      const identityConflicts = [];
      for (const collection of collections) {
        let target = normalizedTarget(normalized, collection);
        let rows2 = itemsByCollection[collection];
        let result = resolveCandidate(target, collection, rows2);
        if (result.state === "ambiguous" && !normalized.runtime && typeof enrichCardIdentity === "function") {
          try {
            const enrichedCard = await enrichCardIdentity(card, collection);
            const enrichedNormalized = normalizeLampaCard(enrichedCard, context);
            if (enrichedNormalized.runtime) {
              normalized = enrichedNormalized;
              target = normalizedTarget(normalized, collection);
              result = resolveCandidate(target, collection, rows2);
            }
          } catch (error) {
            log("warn", "card_identity_enrichment_failed", {
              collection,
              message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 160)
            });
          }
        }
        const missingAnimeType = collection === "anime" && result.state === "not-found" && result.method === "external-id-metadata";
        if ((result.state === "ambiguous" || missingAnimeType) && typeof library.enrichIdentityCandidates === "function") {
          rows2 = await library.enrichIdentityCandidates(collection, rows2, target);
          result = resolveCandidate(target, collection, rows2);
        }
        if (result.state === "resolved") matches.push(result);
        else if (result.state === "ambiguous") ambiguous.push({ collection, candidates: result.candidates || [] });
        else if (result.state === "not-found" && result.method === "external-id-metadata") {
          identityConflicts.push({ collection, method: result.method });
        }
      }
      if (matches.length === 1 && ambiguous.length === 0 && identityConflicts.length === 0) {
        const match = matches[0];
        const media = mediaFromEntry(match.entry);
        const resolvedTarget = {
          state: "resolved",
          collection: match.collection,
          status: match.entry.status || null,
          entry: match.entry,
          identity: match.identity,
          item: {
            ids: media.ids || {},
            title: media.title || media.name || normalized.title,
            year: Number.parseInt(media.year, 10) || normalized.year || void 0,
            runtime: Number.parseFloat(media.runtime || media.duration || "") || normalized.runtime || void 0
          },
          card,
          normalized: { ...normalized, catalog: match.collection },
          context: { ...context, state: "resolved", catalog: match.collection }
        };
        if (card && typeof card === "object") {
          cardContext.remember(card, {
            catalog: match.collection,
            source: normalized.source || card.source || "lampa",
            mediaFormat: normalized.mediaFormat || card.media_type || card.type || "unknown"
          });
        }
        return resolvedTarget;
      }
      if (matches.length > 1 || ambiguous.length > 0 || identityConflicts.length > 0) {
        return {
          state: "ambiguous",
          reason: identityConflicts.length ? "external_identity_conflict" : "multiple_provider_records",
          candidates: matches.concat(ambiguous, identityConflicts),
          normalized,
          context
        };
      }
      if (!hint) {
        if (externalKey(normalized.ids)) {
          const fallbackCollection = collectionFromMediaFormat(normalized.mediaFormat);
          const fallbackNormalized = fallbackCollection ? { ...normalized, catalog: fallbackCollection } : normalized;
          return {
            state: "not-found",
            collection: fallbackCollection,
            status: null,
            identity: normalizedTarget(fallbackNormalized, fallbackCollection),
            item: { ids: normalized.ids, title: normalized.title, year: normalized.year || void 0 },
            card,
            normalized: fallbackNormalized,
            context
          };
        }
        return { state: "unresolved", reason: "lampa_catalog_context_missing", normalized, context };
      }
      return {
        state: "not-found",
        collection: hint,
        status: null,
        identity: normalizedTarget(normalized, hint),
        item: { ids: normalized.ids, title: normalized.title, year: normalized.year || void 0 },
        card,
        normalized,
        context
      };
    }
    function linkKey(target) {
      var _a, _b;
      const ids = ((_a = target.item) == null ? void 0 : _a.ids) || ((_b = target.identity) == null ? void 0 : _b.externalIds) || {};
      const key2 = canonicalSimklId(ids) || externalKey(ids);
      return key2 ? target.collection + ":" + key2 : "";
    }
    function localCardIdentity(card, collection) {
      const normalized = normalizeLampaCard(card, cardContext.resolve(card));
      const resolvedCollection = collection && collection !== "unknown" ? collection : lampaFavoriteCollection(normalized);
      return {
        provider: { id: null, collection: resolvedCollection === "unknown" ? "" : resolvedCollection },
        externalIds: Object.fromEntries(Object.entries(normalized.ids || {}).filter(([namespace, value]) => namespace !== "simkl" && namespace !== "simkl_id" && value !== null && typeof value !== "undefined" && value !== "").map(([namespace, value]) => [namespace.toLowerCase(), String(value)])),
        title: normalized.title,
        year: normalized.year,
        runtime: normalized.runtime,
        mediaFormat: normalized.mediaFormat
      };
    }
    function findLocalLaterCard(card) {
      var _a;
      const cards = favorites.get("wath");
      const byReference = cards.find((item) => item === card);
      if (byReference) return byReference;
      if ((card == null ? void 0 : card.id) === null || typeof (card == null ? void 0 : card.id) === "undefined") return null;
      const requestedFormat = String(card.media_type || card.type || ((_a = cardContext.resolve(card)) == null ? void 0 : _a.mediaFormat) || "").toLowerCase();
      const matches = cards.filter((item) => {
        var _a2;
        if (!item || String(item.id) !== String(card.id)) return false;
        const itemFormat = String(item.media_type || item.type || ((_a2 = cardContext.resolve(item)) == null ? void 0 : _a2.mediaFormat) || "").toLowerCase();
        return !requestedFormat || !itemFormat || requestedFormat === itemFormat;
      });
      return matches.length === 1 ? matches[0] : null;
    }
    async function waitForLocalCardRemoval(card, timeoutMs = 5e3) {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() <= deadline) {
        if (!favorites.get("wath").includes(card)) return;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error("Lampa did not confirm Watch Later removal");
    }
    function findLaterCard(target) {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l;
      const cards = favorites.get("wath");
      const expectedCollection = lampaFavoriteCollection(target.normalized || {});
      const targetIdentity = {
        provider: { id: null, collection: expectedCollection === "unknown" ? "" : expectedCollection },
        externalIds: Object.fromEntries(Object.entries(((_a = target.item) == null ? void 0 : _a.ids) || {}).filter(([namespace, value]) => namespace !== "simkl" && namespace !== "simkl_id" && value !== null && typeof value !== "undefined" && value !== "").map(([namespace, value]) => [namespace.toLowerCase(), String(value)])),
        // Match the user's local card using Lampa's own title first. Simkl may
        // store the same Anime under a romanized/original title (e.g. Meitantei
        // Conan), while an exact shared TMDB ID links it to the Lampa title.
        // The title here disambiguates local Favorites entries; it is not the
        // cross-provider identity key.
        title: ((_b = target.normalized) == null ? void 0 : _b.title) || ((_c = target.card) == null ? void 0 : _c.title) || ((_d = target.card) == null ? void 0 : _d.name) || ((_e = target.item) == null ? void 0 : _e.title) || "",
        year: ((_f = target.normalized) == null ? void 0 : _f.year) || ((_g = target.card) == null ? void 0 : _g.year) || ((_h = target.item) == null ? void 0 : _h.year) || null,
        runtime: ((_i = target.item) == null ? void 0 : _i.runtime) || ((_j = target.normalized) == null ? void 0 : _j.runtime) || null,
        mediaFormat: ((_k = target.normalized) == null ? void 0 : _k.mediaFormat) || "unknown"
      };
      const candidates = cards.filter((item) => {
        const actual = lampaFavoriteCollection(normalizeLampaCard(item, cardContext.resolve(item)));
        return !expectedCollection || expectedCollection === "unknown" || !actual || actual === "unknown" || actual === expectedCollection;
      }).map((card) => ({ card, identity: localCardIdentity(card, expectedCollection) }));
      const result = resolveMediaIdentity(targetIdentity, candidates.map((item) => item.identity));
      if (result.state !== "resolved") return null;
      return ((_l = candidates.find((item) => item.identity === result.candidate)) == null ? void 0 : _l.card) || null;
    }
    function saveLink(target) {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
      const key2 = linkKey(target);
      if (!key2 || ((_a = target.card) == null ? void 0 : _a.id) === null || typeof ((_b = target.card) == null ? void 0 : _b.id) === "undefined") return false;
      const state = getState();
      const ids = { ...((_c = target.item) == null ? void 0 : _c.ids) || {} };
      state.links[key2] = {
        collection: target.collection,
        ids,
        title: ((_d = target.item) == null ? void 0 : _d.title) || ((_e = target.normalized) == null ? void 0 : _e.title) || "",
        year: ((_f = target.item) == null ? void 0 : _f.year) || ((_g = target.normalized) == null ? void 0 : _g.year) || null,
        runtime: ((_h = target.item) == null ? void 0 : _h.runtime) || ((_i = target.normalized) == null ? void 0 : _i.runtime) || null,
        lampa_collection: lampaFavoriteCollection(target.normalized || {}),
        catalog: ((_j = target.normalized) == null ? void 0 : _j.catalog) || "unknown",
        lampa_id: target.card.id
      };
      saveState(state);
      return true;
    }
    function linkedCardForStatusChange(link) {
      const card = {
        id: link == null ? void 0 : link.lampa_id,
        title: (link == null ? void 0 : link.title) || "",
        year: (link == null ? void 0 : link.year) || null,
        ids: { ...(link == null ? void 0 : link.ids) || {} }
      };
      const mediaFormat = (link == null ? void 0 : link.lampa_collection) === "shows" ? "tv" : (link == null ? void 0 : link.lampa_collection) === "movies" ? "movie" : "";
      if (mediaFormat) card.media_type = mediaFormat;
      const catalog = (link == null ? void 0 : link.catalog) || ((link == null ? void 0 : link.collection) === "anime" ? "anime" : (link == null ? void 0 : link.collection) || "unknown");
      cardContext.remember(card, { catalog, mediaFormat: mediaFormat || "unknown" });
      return card;
    }
    function removeLink(target, card = null) {
      const state = getState();
      const key2 = linkKey(target);
      if (key2) delete state.links[key2];
      Object.keys(state.links).forEach((entryKey) => {
        var _a;
        const link = state.links[entryKey];
        if (!link || link.collection !== target.collection) return;
        const targetSimklId = canonicalSimklId(((_a = target.item) == null ? void 0 : _a.ids) || {});
        const linkSimklId = canonicalSimklId(link.ids || {});
        const sameSimklId = targetSimklId && linkSimklId && linkSimklId === targetSimklId;
        const sameCard = !targetSimklId && card && String(link.lampa_id) === String(card.id);
        if (sameCard || sameSimklId) delete state.links[entryKey];
      });
      saveState(state);
    }
    async function updateLater(target, status) {
      if (!target.card) return { changed: false, reason: "no-local-card" };
      const existing = findLaterCard(target);
      if (status === "plantowatch") {
        if (!existing) {
          markLocalMutation("add", target.card);
          mutationDepth += 1;
          try {
            favorites.add(target.card, "wath");
          } catch (error) {
            consumeLocalMutation("add", target.card);
            throw error;
          } finally {
            mutationDepth -= 1;
          }
        }
        const confirmed = findLaterCard(target);
        if (!confirmed) throw new Error("Lampa did not confirm Watch Later insertion");
        saveLink(target);
        return { changed: !existing, card: confirmed };
      }
      if (existing) {
        markLocalMutation("remove", existing);
        mutationDepth += 1;
        try {
          favorites.remove(existing, "wath");
        } catch (error) {
          consumeLocalMutation("remove", existing);
          throw error;
        } finally {
          mutationDepth -= 1;
        }
        const remains = findLaterCard(target);
        if (remains) throw new Error("Lampa did not confirm Watch Later removal");
      }
      removeLink(target, existing);
      return { changed: Boolean(existing) };
    }
    function targetFromProviderEntry(entry, collection, card = null) {
      const media = mediaFromEntry(entry);
      if (!media) throw new Error("Simkl entry media is missing");
      const animeType = String((entry == null ? void 0 : entry.anime_type) || (media == null ? void 0 : media.anime_type) || "").toLowerCase();
      const mediaFormat = collection === "movies" || collection === "anime" && animeType === "movie" ? "movie" : "tv";
      const catalog = collection === "anime" ? "anime" : collection;
      const normalized = card ? normalizeLampaCard(card, cardContext.resolve(card)) : { title: media.title || media.name || "", year: Number.parseInt(media.year, 10) || null, ids: media.ids || {}, mediaFormat, catalog, source: "simkl" };
      normalized.catalog = catalog;
      normalized.mediaFormat = normalized.mediaFormat || mediaFormat;
      return {
        collection,
        item: { ids: media.ids || {}, title: media.title || media.name || "", year: Number.parseInt(media.year, 10) || void 0, runtime: Number.parseFloat(media.runtime || media.duration || "") || void 0 },
        identity: candidateIdentity(entry, collection),
        normalized,
        card,
        entry
      };
    }
    function findLinkForProviderEntry(entry, collection) {
      const media = mediaFromEntry(entry);
      if (!media) return null;
      const targetIdentity = candidateIdentity(entry, collection);
      const state = getState();
      const keyedLinks = Object.entries(state.links).filter(([, link]) => (link == null ? void 0 : link.collection) === collection);
      const candidates = keyedLinks.map(([key2, link]) => ({
        key: key2,
        link,
        identity: {
          provider: { id: canonicalSimklId(link.ids || {}) || null, collection },
          externalIds: Object.fromEntries(Object.entries(link.ids || {}).filter(([namespace, value]) => namespace !== "simkl" && namespace !== "simkl_id" && value !== null && typeof value !== "undefined" && value !== "").map(([namespace, value]) => [namespace.toLowerCase(), String(value)])),
          title: link.title || "",
          year: link.year || null,
          runtime: link.runtime || null,
          mediaFormat: link.lampa_collection === "shows" ? "tv" : "movie"
        }
      }));
      const targetSimklId = targetIdentity.provider.id;
      let eligible = candidates;
      let identityTarget = targetIdentity;
      if (targetSimklId) {
        const exact = candidates.filter((item) => item.identity.provider.id === targetSimklId);
        if (exact.length === 1) return { key: exact[0].key, link: exact[0].link };
        if (exact.length > 1) return null;
        eligible = candidates.filter((item) => !item.identity.provider.id);
        identityTarget = { ...targetIdentity, provider: { id: null, collection } };
      }
      const result = resolveMediaIdentity(identityTarget, eligible.map((item) => item.identity));
      if (result.state !== "resolved") return null;
      const found = eligible.find((item) => item.identity === result.candidate);
      return found ? { key: found.key, link: found.link } : null;
    }
    function cardIdCollision(card) {
      if (!card || card.id === null || typeof card.id === "undefined") return null;
      const expectedCollection = lampaFavoriteCollection(normalizeLampaCard(card, cardContext.resolve(card)));
      return favorites.get("wath").find((existing) => {
        if (!existing || String(existing.id) !== String(card.id)) return false;
        const existingCollection = lampaFavoriteCollection(normalizeLampaCard(existing, cardContext.resolve(existing)));
        if (expectedCollection !== "unknown" && existingCollection !== "unknown" && expectedCollection !== existingCollection) return true;
        const targetIdentity = localCardIdentity(card, expectedCollection);
        const existingIdentity = localCardIdentity(existing, existingCollection);
        return resolveMediaIdentity(targetIdentity, [existingIdentity]).state !== "resolved";
      }) || null;
    }
    async function waitForLaterCard(target, shouldExist, timeoutMs = 5e3) {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() <= deadline) {
        const card = findLaterCard(target);
        if (shouldExist && card) return card;
        if (!shouldExist && !card) return null;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error(shouldExist ? "Lampa did not confirm Watch Later insertion" : "Lampa did not confirm Watch Later removal");
    }
    async function importFromProvider(entry, collection, cardOrResolver) {
      const linked = findLinkForProviderEntry(entry, collection);
      const target = targetFromProviderEntry(entry, collection);
      if (linked) {
        const linkedTarget = {
          ...target,
          card: { id: linked.link.lampa_id, media_type: linked.link.lampa_collection === "shows" ? "tv" : "movie" },
          normalized: { ...target.normalized, mediaFormat: linked.link.lampa_collection === "shows" ? "tv" : "movie", catalog: linked.link.catalog || target.normalized.catalog }
        };
        const linkedCard = findLaterCard(linkedTarget);
        if (linkedCard) return { state: "already-linked", card: linkedCard, link: linked.link };
      }
      const existing = findLaterCard(target);
      if (existing) {
        saveLink({ ...target, card: existing });
        return { state: "already-present", card: existing };
      }
      const card = typeof cardOrResolver === "function" ? await cardOrResolver() : cardOrResolver;
      if (!card || !isObject6(card)) return { state: "unresolved" };
      const resolvedTarget = targetFromProviderEntry(entry, collection, card);
      const collision = cardIdCollision(card);
      if (collision) return { state: "collision", existing: collision, incoming: card };
      markLocalMutation("add", card);
      mutationDepth += 1;
      try {
        favorites.add(card, "wath");
      } catch (error) {
        consumeLocalMutation("add", card);
        throw error;
      } finally {
        mutationDepth -= 1;
      }
      const confirmed = await waitForLaterCard(resolvedTarget, true);
      saveLink({ ...resolvedTarget, card: confirmed });
      return { state: "imported", card: confirmed };
    }
    async function removeFromLater(card) {
      const { normalized, collection } = normalizeCard(card);
      const target = {
        collection,
        item: { ids: normalized.ids || {}, title: normalized.title, year: normalized.year },
        normalized,
        card
      };
      const existing = findLaterCard(target) || findLocalLaterCard(card);
      if (!existing) return { state: "already-absent" };
      markLocalMutation("remove", existing);
      mutationDepth += 1;
      try {
        favorites.remove(existing, "wath");
      } catch (error) {
        consumeLocalMutation("remove", existing);
        throw error;
      } finally {
        mutationDepth -= 1;
      }
      await waitForLocalCardRemoval(existing);
      removeLink(target, existing);
      return { state: "removed", card: existing };
    }
    async function removeFromProvider(entry, collection) {
      const linked = findLinkForProviderEntry(entry, collection);
      if (!linked) return { state: "unlinked" };
      const target = targetFromProviderEntry(entry, collection);
      target.item = { ids: linked.link.ids || target.item.ids, title: linked.link.title || target.item.title, year: linked.link.year || target.item.year };
      target.card = { id: linked.link.lampa_id, media_type: linked.link.lampa_collection === "shows" ? "tv" : "movie" };
      target.normalized.mediaFormat = linked.link.lampa_collection === "shows" ? "tv" : "movie";
      target.normalized.catalog = linked.link.catalog || (collection === "anime" ? "anime" : collection);
      const card = findLaterCard(target);
      if (!card) {
        const collision = favorites.get("wath").some((item) => item && String(item.id) === String(linked.link.lampa_id));
        if (collision) return { state: "collision" };
        const state2 = getState();
        delete state2.links[linked.key];
        saveState(state2);
        const changeCard = linkedCardForStatusChange(linked.link);
        emitStatusChange(changeCard, entry.status || null, { ...target, card: changeCard });
        return { state: "already-absent", card: changeCard };
      }
      markLocalMutation("remove", card);
      mutationDepth += 1;
      try {
        favorites.remove(card, "wath");
      } catch (error) {
        consumeLocalMutation("remove", card);
        throw error;
      } finally {
        mutationDepth -= 1;
      }
      await waitForLaterCard(target, false);
      const state = getState();
      delete state.links[linked.key];
      saveState(state);
      emitStatusChange(card, entry.status || null, target);
      return { state: "removed", card };
    }
    async function removeMissingLink(linkKeyValue) {
      const state = getState();
      const link = state.links[linkKeyValue];
      if (!link) return { state: "already-unlinked" };
      const changeCard = linkedCardForStatusChange(link);
      const target = {
        collection: link.collection,
        item: { ids: link.ids || {}, title: link.title || "", year: link.year || null, runtime: link.runtime || null },
        normalized: {
          ids: link.ids || {},
          title: link.title || "",
          year: link.year || null,
          mediaFormat: link.lampa_collection === "shows" ? "tv" : "movie",
          catalog: link.catalog || (link.collection === "anime" ? "anime" : link.collection)
        },
        card: changeCard
      };
      const card = findLaterCard(target);
      if (!card) {
        const collision = favorites.get("wath").some((item) => item && String(item.id) === String(link.lampa_id));
        if (collision) return { state: "collision" };
        delete state.links[linkKeyValue];
        saveState(state);
        emitStatusChange(changeCard, null, target);
        return { state: "already-absent", card: changeCard };
      }
      markLocalMutation("remove", card);
      mutationDepth += 1;
      try {
        favorites.remove(card, "wath");
      } catch (error) {
        consumeLocalMutation("remove", card);
        throw error;
      } finally {
        mutationDepth -= 1;
      }
      await waitForLaterCard(target, false);
      const updated = getState();
      delete updated.links[linkKeyValue];
      saveState(updated);
      emitStatusChange(card || changeCard, null, { ...target, card: card || changeCard });
      return { state: "removed", card };
    }
    async function getStatus(card) {
      const target = await resolveCard(card);
      if (target.state === "ambiguous" || target.state === "unresolved") return target;
      if (target.state === "resolved" && target.card) saveLink(target);
      return target;
    }
    async function setStatus(card, status) {
      var _a, _b;
      const target = await resolveCard(card);
      if (target.state === "ambiguous") {
        const error = new Error("The Lampa card matches multiple Simkl records; status change was not applied");
        error.code = "AMBIGUOUS_IDENTITY";
        throw error;
      }
      if (target.state === "unresolved") {
        const error = new Error("The Lampa catalog is unknown; select Anime, Movies, or TV context first");
        error.code = "UNKNOWN_COLLECTION";
        throw error;
      }
      statusService.assertAllowed({ provider: { collection: target.collection } }, status);
      if (target.state === "resolved" && target.status === status) {
        let local2;
        try {
          local2 = await updateLater(target, status);
        } catch (error) {
          local2 = { changed: false, error: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180) };
          log("warn", "status_local_reconciliation_failed", {
            collection: target.collection,
            status,
            simklId: canonicalSimklId((_a = target.item) == null ? void 0 : _a.ids) || null,
            code: (error == null ? void 0 : error.code) || "",
            message: local2.error
          });
        }
        emitStatusChange(card, status, target);
        log("info", "status_unchanged_reconciled", {
          collection: target.collection,
          status,
          simklId: canonicalSimklId((_b = target.item) == null ? void 0 : _b.ids) || null,
          laterChanged: local2.changed,
          laterSyncFailed: Boolean(local2.error)
        });
        return { ...target, local: local2, unchanged: true };
      }
      const response = await provider.request("POST", "/sync/add-to-list", {
        [target.collection]: [{ ...target.item, to: status }]
      }, { deduplicate: false });
      library.invalidate(target.collection);
      await library.getCollections([target.collection], { forceFull: true });
      const refreshed = await resolveCard(card);
      if (refreshed.state !== "resolved" || refreshed.status !== status) {
        const error = new Error("Simkl did not confirm the requested status after the write");
        error.code = "PROVIDER_STATUS_NOT_CONFIRMED";
        throw error;
      }
      emitStatusChange(card, status, refreshed);
      let local;
      try {
        local = await updateLater(refreshed, status);
      } catch (error) {
        local = { changed: false, error: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180) };
        log("warn", "status_local_reconciliation_failed", {
          collection: target.collection,
          status,
          simklId: canonicalSimklId(refreshed.item.ids) || null,
          code: (error == null ? void 0 : error.code) || "",
          message: local.error
        });
      }
      log("info", "status_changed", {
        collection: target.collection,
        status,
        simklId: canonicalSimklId(refreshed.item.ids) || null,
        laterChanged: local.changed,
        laterSyncFailed: Boolean(local.error)
      });
      return { ...refreshed, response, local };
    }
    async function setStatuses(cards, status = "plantowatch", { force = false } = {}) {
      var _a, _b, _c, _d;
      if (!Array.isArray(cards)) throw new TypeError("cards must be an array");
      const report = { uploaded: 0, unchanged: 0, conflicts: [], unresolved: [], failed: [] };
      const groups = { movies: [], shows: [], anime: [] };
      for (const card of cards) {
        try {
          const target = await resolveCard(card);
          if (target.state === "ambiguous" || target.state === "unresolved") {
            report.unresolved.push({ card, state: target.state, reason: target.reason || "identity-unresolved" });
            continue;
          }
          if (target.state === "resolved") {
            if (target.status === status) {
              report.unchanged += 1;
              continue;
            }
            if (!force) {
              report.conflicts.push({ card, target });
              continue;
            }
          }
          if (!groups[target.collection]) {
            report.unresolved.push({ card, state: "unresolved", reason: "unsupported-collection" });
            continue;
          }
          statusService.assertAllowed({ provider: { collection: target.collection } }, status);
          if (!Object.keys(((_a = target.item) == null ? void 0 : _a.ids) || {}).some((key2) => target.item.ids[key2] !== null && typeof target.item.ids[key2] !== "undefined" && target.item.ids[key2] !== "")) {
            report.unresolved.push({ card, state: "unresolved", reason: "provider-identifiers-missing" });
            continue;
          }
          groups[target.collection].push(target);
        } catch (error) {
          report.failed.push({ card, message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180) });
        }
      }
      const submitted = [];
      for (const collection of COLLECTIONS2) {
        const targets = groups[collection];
        if (!targets.length) continue;
        try {
          const payload = {
            [collection]: targets.map((target) => ({ ...target.item, to: status }))
          };
          const response = await provider.request("POST", "/sync/add-to-list", payload, { deduplicate: false });
          library.invalidate(collection);
          submitted.push({ collection, targets, response });
          log("info", "status_batch_submitted", {
            collection,
            status,
            count: targets.length,
            added: (_c = (_b = response == null ? void 0 : response.added) == null ? void 0 : _b[collection]) != null ? _c : null,
            notFound: Array.isArray((_d = response == null ? void 0 : response.not_found) == null ? void 0 : _d[collection]) ? response.not_found[collection].length : 0
          });
        } catch (error) {
          for (const target of targets) {
            report.failed.push({ card: target.card, collection, message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180) });
          }
        }
      }
      if (submitted.length) {
        try {
          await library.getCollections(submitted.map((group) => group.collection), { forceFull: true });
        } catch (error) {
          for (const group of submitted) {
            for (const target of group.targets) {
              report.failed.push({ card: target.card, collection: group.collection, message: String((error == null ? void 0 : error.message) || "library verification failed").slice(0, 180) });
            }
          }
          return report;
        }
        for (const group of submitted) {
          for (const target of group.targets) {
            try {
              const refreshed = await resolveCard(target.card);
              if (refreshed.state !== "resolved" || refreshed.status !== status) {
                report.unresolved.push({
                  card: target.card,
                  state: refreshed.state,
                  reason: refreshed.state === "resolved" ? "provider-status-mismatch" : "provider-did-not-confirm-write"
                });
                continue;
              }
              const local = await updateLater(refreshed, status);
              report.uploaded += 1;
              log("info", "status_changed_batch", {
                collection: group.collection,
                status,
                simklId: canonicalSimklId(refreshed.item.ids) || null,
                laterChanged: local.changed
              });
              emitStatusChange(target.card, status, refreshed);
            } catch (error) {
              report.failed.push({ card: target.card, message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180) });
            }
          }
        }
      }
      return report;
    }
    async function removeFromSimkl(card) {
      var _a;
      const target = await resolveCard(card);
      if (target.state !== "resolved") {
        const error = new Error(target.state === "ambiguous" ? "The Lampa card matches multiple Simkl records" : "No Simkl library entry was resolved");
        error.code = target.state === "ambiguous" ? "AMBIGUOUS_IDENTITY" : "NOT_IN_LIBRARY";
        throw error;
      }
      const response = await provider.request("POST", "/sync/history/remove", {
        [target.collection]: [target.item]
      }, { deduplicate: false });
      library.invalidate(target.collection);
      await library.getCollections([target.collection], { forceFull: true });
      const refreshed = await resolveCard(card);
      if (refreshed.state === "resolved") {
        const error = new Error("Simkl still returns the item after the remove request");
        error.code = "PROVIDER_REMOVE_NOT_CONFIRMED";
        throw error;
      }
      emitStatusChange(card, null, target);
      let local;
      try {
        local = await updateLater(target, null);
      } catch (error) {
        local = { changed: false, error: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180) };
        log("warn", "remove_local_reconciliation_failed", {
          collection: target.collection,
          simklId: canonicalSimklId((_a = target.item) == null ? void 0 : _a.ids) || null,
          code: (error == null ? void 0 : error.code) || "",
          message: local.error
        });
      }
      return { state: "not-found", status: null, response, local };
    }
    async function onFavoriteAdded(event) {
      var _a;
      if (!event || event.where !== "wath") return;
      const card = event.card || event.data || null;
      const ownMutation = consumeLocalMutation("add", card);
      if (ownMutation || mutationDepth) return;
      if (!card || !provider.getAccountId()) return;
      try {
        const result = await setStatus(card, "plantowatch");
        if ((_a = result == null ? void 0 : result.local) == null ? void 0 : _a.error) {
          log("warn", "favorite_added_local_reconciliation_failed", {
            code: result.local.code || "",
            message: String(result.local.error).slice(0, 180)
          });
        }
      } catch (error) {
        log("warn", "favorite_added_to_simkl_failed", {
          code: error.code || "",
          message: String(error.message || "unknown").slice(0, 180)
        });
      }
    }
    function onFavoriteRemoved(event) {
      if (!event || event.where !== "wath") return;
      const card = event.card || event.data || null;
      const ownMutation = consumeLocalMutation("remove", card);
      if (ownMutation || mutationDepth || event.method !== "id") return;
      if (!card || !provider.getAccountId()) return;
      try {
        const state = getState();
        const removedLinks = Object.keys(state.links).filter(
          (key2) => {
            var _a;
            return String((_a = state.links[key2]) == null ? void 0 : _a.lampa_id) === String(card.id);
          }
        );
        removedLinks.forEach((key2) => {
          delete state.links[key2];
        });
        if (removedLinks.length) saveState(state);
      } catch (error) {
        log("warn", "favorite_remove_link_cleanup_failed", {
          message: String(error.message || "unknown").slice(0, 160)
        });
      }
    }
    function start() {
      unsubscribeAdd = favorites.on("add", onFavoriteAdded);
      unsubscribeRemove = favorites.on("remove", onFavoriteRemoved);
    }
    function stop() {
      unsubscribeAdd == null ? void 0 : unsubscribeAdd();
      unsubscribeRemove == null ? void 0 : unsubscribeRemove();
      unsubscribeAdd = null;
      unsubscribeRemove = null;
    }
    return Object.freeze({
      id: "watchlist-service",
      start,
      stop,
      resolveCard,
      getStatus,
      setStatus,
      setStatuses,
      onStatusChange,
      removeFromSimkl,
      isMutating: () => mutationDepth > 0,
      getLocalState: getState,
      saveLocalState: saveState,
      findLinkForProviderEntry,
      findLaterCard,
      importFromProvider,
      removeFromProvider,
      removeMissingLink,
      removeFromLater
    });
  }

  // src/features/watchlist/watchlist-sync.js
  var COLLECTIONS3 = ["shows", "movies", "anime"];
  var INITIAL_SYNC_REVISION = 6;
  function canonicalSimklId2(ids) {
    var _a, _b;
    const value = (_b = (_a = ids == null ? void 0 : ids.simkl) != null ? _a : ids == null ? void 0 : ids.simkl_id) != null ? _b : null;
    return value === null || typeof value === "undefined" || value === "" ? "" : String(value);
  }
  function mediaFromEntry2(entry) {
    return (entry == null ? void 0 : entry.movie) || (entry == null ? void 0 : entry.show) || (entry == null ? void 0 : entry.anime) || null;
  }
  function linkIdentity(link, collection) {
    const ids = (link == null ? void 0 : link.ids) || {};
    return {
      provider: { id: canonicalSimklId2(ids) || null, collection },
      externalIds: Object.fromEntries(Object.entries(ids).filter(([namespace, value]) => namespace !== "simkl" && namespace !== "simkl_id" && value !== null && typeof value !== "undefined" && value !== "").map(([namespace, value]) => [namespace.toLowerCase(), String(value)])),
      title: (link == null ? void 0 : link.title) || "",
      year: Number.parseInt(link == null ? void 0 : link.year, 10) || null,
      runtime: Number.parseFloat((link == null ? void 0 : link.runtime) || "") || null,
      mediaFormat: (link == null ? void 0 : link.lampa_collection) === "shows" ? "tv" : "movie"
    };
  }
  function linkMatchesEntry(link, entry, collection) {
    if (!link || link.collection !== collection) return false;
    const result = resolveMediaIdentity(linkIdentity(link, collection), [simklEntryIdentity(entry, collection)]);
    return result.state === "resolved";
  }
  function createWatchlistSyncFeature({
    library,
    watchlist,
    favorites,
    mediaResolver,
    activity = null,
    storage,
    logger = null,
    now = () => Date.now()
  } = {}) {
    if (!library || typeof library.getCollections !== "function") throw new TypeError("Simkl library repository is required");
    if (!watchlist || typeof watchlist.importFromProvider !== "function") throw new TypeError("Watchlist service is required");
    if (!favorites || typeof favorites.get !== "function") throw new TypeError("Lampa Favorites adapter is required");
    if (!mediaResolver || typeof mediaResolver.resolve !== "function") throw new TypeError("Lampa media resolver is required");
    if (!storage || typeof storage.get !== "function") throw new TypeError("Storage adapter is required");
    let started = false;
    let pollPromise = null;
    let lastPollAt = 0;
    let lastReport = null;
    function log(level, event, details = {}) {
      var _a;
      (_a = logger == null ? void 0 : logger[level]) == null ? void 0 : _a.call(logger, "watchlist_sync." + event, details);
    }
    function accountId() {
      try {
        return String(library.getAccountId() || "");
      } catch {
        return "";
      }
    }
    function saveCheckpoint(patch) {
      const state = watchlist.getLocalState();
      Object.assign(state, patch, { account_id: accountId() });
      watchlist.saveLocalState(state);
    }
    function entryKey(entry, collection) {
      const media = mediaFromEntry2(entry);
      const simklId = canonicalSimklId2((media == null ? void 0 : media.ids) || {});
      if (simklId) return collection + ":" + simklId;
      const ids = (media == null ? void 0 : media.ids) || {};
      const external2 = Object.keys(ids).sort().filter((key2) => ids[key2] !== null && typeof ids[key2] !== "undefined" && ids[key2] !== "").map((key2) => key2 + ":" + String(ids[key2])).join("|");
      return collection + ":" + external2 + ":" + normalizedTitle((media == null ? void 0 : media.title) || (media == null ? void 0 : media.name)) + ":" + String((media == null ? void 0 : media.year) || "");
    }
    async function reconcileCollections(itemsByCollection) {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
      const report = {
        imported: 0,
        alreadyPresent: 0,
        removed: 0,
        collisions: [],
        unresolved: [],
        failures: []
      };
      for (const collection of COLLECTIONS3) {
        const items = Array.isArray(itemsByCollection[collection]) ? itemsByCollection[collection] : [];
        const state = watchlist.getLocalState();
        const linkedKeys = Object.keys(state.links || {}).filter((key2) => {
          var _a2;
          return ((_a2 = state.links[key2]) == null ? void 0 : _a2.collection) === collection;
        });
        for (const key2 of linkedKeys) {
          const link = (_a = watchlist.getLocalState().links) == null ? void 0 : _a[key2];
          if (!link) continue;
          const matched = items.find((entry) => linkMatchesEntry(link, entry, collection));
          if (!matched) {
            try {
              const result = await watchlist.removeMissingLink(key2);
              if (result.state === "removed" || result.state === "already-absent") report.removed += 1;
              else if (result.state === "collision") report.collisions.push({ collection, key: key2, reason: "local-id-collision" });
              else if (result.state === "failed") report.failures.push({ collection, key: key2, status: Number(result.status) || 0, code: String(result.code || ""), message: String(result.message || "watchlist removal failed").slice(0, 180) });
            } catch (error) {
              report.failures.push({ collection, key: key2, status: Number(error == null ? void 0 : error.status) || 0, code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""), message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180) });
            }
          } else if (matched.status !== "plantowatch") {
            try {
              const result = await watchlist.removeFromProvider(matched, collection);
              if (result.state === "removed" || result.state === "already-absent") report.removed += 1;
              else if (result.state === "collision") report.collisions.push({ collection, key: key2, reason: "local-id-collision" });
              else if (result.state === "failed") report.failures.push({ collection, key: key2, status: Number(result.status) || 0, code: String(result.code || ""), message: String(result.message || "provider removal failed").slice(0, 180) });
            } catch (error) {
              report.failures.push({
                collection,
                key: key2,
                simklId: canonicalSimklId2(((_b = mediaFromEntry2(matched)) == null ? void 0 : _b.ids) || "") || null,
                status: Number(error == null ? void 0 : error.status) || 0,
                code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""),
                message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
              });
            }
          }
        }
        for (const entry of items) {
          if ((entry == null ? void 0 : entry.status) !== "plantowatch") continue;
          try {
            const result = await watchlist.importFromProvider(
              entry,
              collection,
              () => mediaResolver.resolve(entry, collection, { candidates: items })
            );
            if (result.state === "imported") report.imported += 1;
            else if (result.state === "already-present" || result.state === "already-linked") report.alreadyPresent += 1;
            else if (result.state === "collision") {
              report.collisions.push({
                collection,
                simklId: canonicalSimklId2(((_c = mediaFromEntry2(entry)) == null ? void 0 : _c.ids) || "") || null,
                title: ((_d = mediaFromEntry2(entry)) == null ? void 0 : _d.title) || ((_e = mediaFromEntry2(entry)) == null ? void 0 : _e.name) || "",
                existing: result.existing,
                incoming: result.incoming
              });
            } else if (result.state === "failed") report.failures.push({
              collection,
              simklId: canonicalSimklId2(((_f = mediaFromEntry2(entry)) == null ? void 0 : _f.ids) || "") || null,
              status: Number(result.status) || 0,
              code: String(result.code || ""),
              message: String(result.message || "watchlist import failed").slice(0, 180)
            });
            else report.unresolved.push({
              collection,
              simklId: canonicalSimklId2(((_g = mediaFromEntry2(entry)) == null ? void 0 : _g.ids) || "") || null,
              title: ((_h = mediaFromEntry2(entry)) == null ? void 0 : _h.title) || ((_i = mediaFromEntry2(entry)) == null ? void 0 : _i.name) || "",
              state: result.state
            });
          } catch (error) {
            report.failures.push({
              collection,
              simklId: canonicalSimklId2(((_j = mediaFromEntry2(entry)) == null ? void 0 : _j.ids) || "") || null,
              status: Number(error == null ? void 0 : error.status) || 0,
              code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""),
              message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
            });
          }
        }
      }
      return report;
    }
    async function poll({ forceFull = false, refreshActivities = false } = {}) {
      if (!started) return { state: "stopped" };
      if (!accountId()) return { state: "disconnected" };
      if (pollPromise) return pollPromise;
      const task = (async () => {
        var _a;
        let items;
        let libraryError = null;
        try {
          items = await library.getCollections(COLLECTIONS3, { forceFull, refreshActivities });
        } catch (error) {
          libraryError = error;
        }
        if (libraryError) {
          throw libraryError;
        }
        if (!accountId()) return { state: "account-changed" };
        const report = await reconcileCollections(items);
        lastPollAt = now();
        lastReport = report;
        if (report.imported || report.removed) {
          try {
            (_a = activity == null ? void 0 : activity.refreshWatchLater) == null ? void 0 : _a.call(activity);
          } catch (error) {
            log("warn", "later_view_refresh_failed", {
              message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
            });
          }
        }
        saveCheckpoint({
          last_remote_sync_at: new Date(lastPollAt).toISOString(),
          last_remote_sync_account: accountId()
        });
        log(report.failures.length ? "warn" : "info", "poll_complete", {
          forceFull,
          refreshActivities,
          imported: report.imported,
          removed: report.removed,
          collisions: report.collisions.length,
          unresolved: report.unresolved.length,
          failures: report.failures.length
        });
        return { state: "complete", ...report };
      })();
      pollPromise = task;
      try {
        return await task;
      } catch (error) {
        log("warn", "poll_failed", {
          status: Number(error == null ? void 0 : error.status) || 0,
          code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""),
          message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
        });
        return {
          state: "failed",
          status: Number(error == null ? void 0 : error.status) || 0,
          code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""),
          message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
        };
      } finally {
        if (pollPromise === task) pollPromise = null;
      }
    }
    async function runInitialSync({ decisions = {} } = {}) {
      var _a, _b, _c;
      if (!accountId()) return { state: "disconnected" };
      const state = watchlist.getLocalState();
      if (state.initial_sync_completed_at && Number(state.initial_sync_revision || 0) >= INITIAL_SYNC_REVISION) {
        return { state: "already-completed", completedAt: state.initial_sync_completed_at };
      }
      const report = {
        uploaded: 0,
        unchanged: 0,
        conflicts: [],
        unresolved: [],
        failures: []
      };
      await library.getCollections(COLLECTIONS3, { forceFull: true });
      const localCards = favorites.get("wath").slice();
      const toUpload = [];
      for (const card of localCards) {
        try {
          const current = await watchlist.getStatus(card);
          if (current.state === "not-found") {
            toUpload.push(card);
            continue;
          }
          if (current.state === "resolved" && current.status === "plantowatch") {
            report.unchanged += 1;
            continue;
          }
          if (current.state === "resolved") {
            const key2 = String(current.collection) + ":" + String((_a = card.id) != null ? _a : entryKey(current.entry, current.collection));
            const choice = decisions[key2] || "";
            const conflict = {
              key: key2,
              card,
              collection: current.collection,
              currentStatus: current.status,
              simklId: canonicalSimklId2(((_b = current.item) == null ? void 0 : _b.ids) || {}) || null,
              title: ((_c = current.item) == null ? void 0 : _c.title) || card.title || card.name || ""
            };
            if (choice === "lampa") toUpload.push(card);
            else if (choice === "simkl") await watchlist.removeFromLater(card);
            else report.conflicts.push(conflict);
            continue;
          }
          report.unresolved.push({
            card,
            state: current.state,
            reason: current.reason || "identity-unresolved"
          });
        } catch (error) {
          report.failures.push({
            title: (card == null ? void 0 : card.title) || (card == null ? void 0 : card.name) || "",
            message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
          });
        }
      }
      if (toUpload.length) {
        const uploadReport = await watchlist.setStatuses(toUpload, "plantowatch", { force: true });
        report.uploaded += uploadReport.uploaded || 0;
        report.unchanged += uploadReport.unchanged || 0;
        report.conflicts.push(...(uploadReport.conflicts || []).map((conflict) => {
          var _a2, _b2, _c2, _d, _e, _f, _g, _h, _i, _j, _k;
          return {
            key: String(((_a2 = conflict.target) == null ? void 0 : _a2.collection) || "unknown") + ":" + String((_c2 = (_b2 = conflict.card) == null ? void 0 : _b2.id) != null ? _c2 : ""),
            card: conflict.card,
            collection: ((_d = conflict.target) == null ? void 0 : _d.collection) || "unknown",
            currentStatus: ((_e = conflict.target) == null ? void 0 : _e.status) || "unknown",
            simklId: canonicalSimklId2(((_g = (_f = conflict.target) == null ? void 0 : _f.item) == null ? void 0 : _g.ids) || {}) || null,
            title: ((_i = (_h = conflict.target) == null ? void 0 : _h.item) == null ? void 0 : _i.title) || ((_j = conflict.card) == null ? void 0 : _j.title) || ((_k = conflict.card) == null ? void 0 : _k.name) || ""
          };
        }));
        report.unresolved.push(...uploadReport.unresolved || []);
        report.failures.push(...uploadReport.failed || []);
      }
      const refreshed = await library.getCollections(COLLECTIONS3);
      const reverse = await reconcileCollections(refreshed);
      report.reverse = reverse;
      if (report.conflicts.length || report.unresolved.length || report.failures.length || reverse.collisions.length || reverse.unresolved.length || reverse.failures.length) {
        log("warn", "initial_sync_incomplete", {
          conflicts: report.conflicts.length,
          unresolved: report.unresolved.length,
          failures: report.failures.length
        });
        return { state: "incomplete", ...report };
      }
      const completedAt = new Date(now()).toISOString();
      saveCheckpoint({
        initial_sync_completed_at: completedAt,
        initial_sync_revision: INITIAL_SYNC_REVISION
      });
      log("info", "initial_sync_complete", {
        uploaded: report.uploaded,
        unchanged: report.unchanged,
        imported: reverse.imported
      });
      return { state: "complete", completedAt, ...report };
    }
    function start() {
      if (started) return;
      started = true;
    }
    function stop() {
      if (!started) return;
      started = false;
    }
    return Object.freeze({
      id: "watchlist-sync-engine",
      syncParticipantId: "watchlist-sync",
      syncOrder: 0,
      start,
      stop,
      poll,
      runInitialSync,
      getState: () => ({
        started,
        queuedPoll: null,
        lastPollAt,
        polling: Boolean(pollPromise),
        lastReport,
        last_successful_poll_at: lastPollAt ? new Date(lastPollAt).toISOString() : null
      }),
      shouldRetry(result) {
        var _a, _b, _c, _d, _e, _f;
        if (!result || result.state === "disconnected" || result.state === "stopped") return false;
        if (result.state === "failed") {
          const status = Number(result.status || ((_a = result.error) == null ? void 0 : _a.status)) || 0;
          const code = String(result.code || ((_b = result.error) == null ? void 0 : _b.apiCode) || ((_c = result.error) == null ? void 0 : _c.code) || "");
          const message = String(result.message || ((_d = result.error) == null ? void 0 : _d.message) || "");
          return status !== 429 && !/(user_limit_exceeded|rate[_ -]?limit(?:ed)?|quota)/i.test(code + " " + message) && (status === 0 || status === 408 || status === 425 || status >= 500);
        }
        if (((_e = result.collisions) == null ? void 0 : _e.length) || ((_f = result.unresolved) == null ? void 0 : _f.length)) return false;
        return Array.isArray(result.failures) && result.failures.some((failure) => {
          const status = Number(failure == null ? void 0 : failure.status) || 0;
          const signature = String((failure == null ? void 0 : failure.code) || "") + " " + String((failure == null ? void 0 : failure.message) || "");
          return !/(user_limit_exceeded|rate[_ -]?limit(?:ed)?|quota)/i.test(signature) && (status === 0 || status === 408 || status === 425 || status >= 500);
        });
      }
    });
  }

  // src/ui/status-icons.js
  var SIMKL_STATUS_ICONS = Object.freeze({
    none: '<path d="M6 4.5h12v15l-6-3.4-6 3.4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 8v6m-3-3h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    watching: '<path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" stroke-width="2"/>',
    plantowatch: '<rect x="3.6" y="4.6" width="16.8" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.8 9.1h16.4M8 2.8v3.6m8-3.6v3.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="16.6" cy="16.2" r="4.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M16.6 13.9v2.5l1.6 1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    completed: '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="m7.3 12.2 3.1 3.1 6.4-6.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    hold: '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.2 8.2v7.6m5.6-7.6v7.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    dropped: '<path d="M17 14V2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20v12h-5.2a2 2 0 0 0-2 1.8c-.12 1.3-.4 2.55-.8 3.7-.3.8-1.3 1-1.8.4Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    remove: '<path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    back: '<path d="M19 12H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="m12 19-7-7 7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    loading: '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3.2 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    disconnected: '<path d="M8.5 17.5H18a3.5 3.5 0 0 0 .5-7 6.2 6.2 0 0 0-11.9-1.4A4.3 4.3 0 0 0 8.5 17.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="m9 9 6 6m0-6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    error: '<path d="M12 3.2 22 20.5H2L12 3.2Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9v5m0 3h.01" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  });
  function simklStatusSvg(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (SIMKL_STATUS_ICONS[name] || SIMKL_STATUS_ICONS.none) + "</svg>";
  }

  // src/ui/watchlist-ui.js
  var TEXT = {
    en: {
      button: "Simkl",
      loading: "Loading\u2026",
      disconnected: "Connect Simkl first",
      ambiguous: "More than one Simkl match. Status was not guessed.",
      unknown: "The Lampa catalog is unknown for this card.",
      menu: "Simkl status",
      current: "Current status",
      watching: "Watching",
      planned: "Plan to Watch",
      completed: "Completed",
      hold: "On Hold",
      dropped: "Dropped",
      remove: "Remove from Simkl",
      removeTitle: "Remove from Simkl?",
      removeLaterTitle: "Remove from Lampa Watch Later?",
      removeDescription: "This permanently removes the title from your Simkl library, including watch history, ratings, memos, and lists. The linked Lampa Later card will also be removed.",
      cancel: "Cancel",
      confirm: "Remove",
      changed: "Simkl status updated: ",
      laterAdded: "Added to Lampa Watch Later.",
      laterRemoved: "Removed from Lampa Watch Later.",
      laterRemovedOnly: "Removed from Lampa Watch Later only; Simkl was not changed.",
      laterRemoveFailed: "Could not remove item from Lampa Watch Later: ",
      laterSyncFailed: "Simkl was updated, but Lampa Watch Later sync failed: ",
      removeLocalSyncFailed: "Simkl was removed, but Lampa Watch Later cleanup failed: ",
      updateFailed: "Could not update Simkl status: ",
      readFailed: "Could not read Simkl status: ",
      removeFailed: "Could not remove item from Simkl: "
    },
    ru: {
      button: "Simkl",
      loading: "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026",
      disconnected: "\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u0435 Simkl",
      ambiguous: "\u041D\u0430\u0439\u0434\u0435\u043D\u043E \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0437\u0430\u043F\u0438\u0441\u0435\u0439 Simkl. \u0421\u0442\u0430\u0442\u0443\u0441 \u043D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438.",
      unknown: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u043F\u0440\u0435\u0434\u0435\u043B\u0438\u0442\u044C \u043A\u0430\u0442\u0430\u043B\u043E\u0433 Lampa \u0434\u043B\u044F \u044D\u0442\u043E\u0439 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438.",
      menu: "\u0421\u0442\u0430\u0442\u0443\u0441 Simkl",
      current: "\u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u0441\u0442\u0430\u0442\u0443\u0441",
      watching: "\u0421\u043C\u043E\u0442\u0440\u044E",
      planned: "\u0417\u0430\u043F\u043B\u0430\u043D\u0438\u0440\u043E\u0432\u0430\u043D\u043E",
      completed: "\u041F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u043E",
      hold: "\u041E\u0442\u043B\u043E\u0436\u0435\u043D\u043E",
      dropped: "\u0411\u0440\u043E\u0448\u0435\u043D\u043E",
      remove: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0438\u0437 Simkl",
      removeTitle: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0438\u0437 Simkl?",
      removeLaterTitle: "\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 Lampa Later?",
      removeDescription: "\u0417\u0430\u043F\u0438\u0441\u044C \u0431\u0443\u0434\u0435\u0442 \u043F\u043E\u043B\u043D\u043E\u0441\u0442\u044C\u044E \u0443\u0434\u0430\u043B\u0435\u043D\u0430 \u0438\u0437 \u0431\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0438 Simkl, \u0432\u043A\u043B\u044E\u0447\u0430\u044F \u0438\u0441\u0442\u043E\u0440\u0438\u044E \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u043E\u0432, \u043E\u0446\u0435\u043D\u043A\u0438, \u0437\u0430\u043C\u0435\u0442\u043A\u0438 \u0438 \u0441\u043F\u0438\u0441\u043A\u0438. \u0421\u0432\u044F\u0437\u0430\u043D\u043D\u0430\u044F \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u0442\u0430\u043A\u0436\u0435 \u0431\u0443\u0434\u0435\u0442 \u0443\u0434\u0430\u043B\u0435\u043D\u0430 \u0438\u0437 Lampa Later.",
      cancel: "\u041E\u0442\u043C\u0435\u043D\u0430",
      confirm: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C",
      changed: "\u0421\u0442\u0430\u0442\u0443\u0441 Simkl \u0438\u0437\u043C\u0435\u043D\u0451\u043D: ",
      laterAdded: "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u043E \u0432 Lampa Watch Later.",
      laterRemoved: "\u0423\u0434\u0430\u043B\u0435\u043D\u043E \u0438\u0437 Lampa Watch Later.",
      laterRemovedOnly: "\u0423\u0434\u0430\u043B\u0435\u043D\u043E \u0442\u043E\u043B\u044C\u043A\u043E \u0438\u0437 Lampa Later; \u0441\u0442\u0430\u0442\u0443\u0441 Simkl \u043D\u0435 \u043C\u0435\u043D\u044F\u043B\u0441\u044F.",
      laterRemoveFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C \u0438\u0437 Lampa Later: ",
      laterSyncFailed: "\u0421\u0442\u0430\u0442\u0443\u0441 Simkl \u0438\u0437\u043C\u0435\u043D\u0451\u043D, \u043D\u043E \u0441\u0438\u043D\u0445\u0440\u043E\u043D\u0438\u0437\u0430\u0446\u0438\u044F Lampa Watch Later \u043D\u0435 \u0443\u0434\u0430\u043B\u0430\u0441\u044C: ",
      removeLocalSyncFailed: "\u0417\u0430\u043F\u0438\u0441\u044C \u0443\u0434\u0430\u043B\u0435\u043D\u0430 \u0438\u0437 Simkl, \u043D\u043E \u043E\u0447\u0438\u0441\u0442\u043A\u0430 Lampa Watch Later \u043D\u0435 \u0443\u0434\u0430\u043B\u0430\u0441\u044C: ",
      updateFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0441\u0442\u0430\u0442\u0443\u0441 Simkl: ",
      readFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0441\u0442\u0430\u0442\u0443\u0441 Simkl: ",
      removeFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C \u0438\u0437 Simkl: "
    }
  };
  var STATUS_ORDER = ["watching", "plantowatch", "completed", "hold", "dropped"];
  function createWatchlistUI({ Lampa, root = typeof window !== "undefined" ? window : null, watchlist, provider, favorites, createRemovalInterceptor, cardContext, logger = null } = {}) {
    var _a;
    if (!watchlist || !provider || !favorites || typeof createRemovalInterceptor !== "function" || !cardContext) {
      throw new TypeError("Watchlist service, provider, Favorites, and card context are required");
    }
    if (!((_a = Lampa == null ? void 0 : Lampa.Listener) == null ? void 0 : _a.follow)) {
      return Object.freeze({
        id: "watchlist-ui",
        start() {
        },
        stop() {
        },
        rememberCatalogResults() {
          return 0;
        },
        available: false
      });
    }
    const $ = (root == null ? void 0 : root.jQuery) || (root == null ? void 0 : root.$);
    const language = () => {
      var _a2, _b;
      try {
        const value = String(((_b = (_a2 = Lampa.Storage) == null ? void 0 : _a2.get) == null ? void 0 : _b.call(_a2, "language", "ru")) || "ru").toLowerCase().split(/[-_]/)[0];
        return value === "ru" ? "ru" : "en";
      } catch {
        return "ru";
      }
    };
    const tr = (key2) => TEXT[language()][key2] || TEXT.en[key2] || key2;
    const notify = (message) => {
      var _a2, _b, _c, _d;
      try {
        if (typeof ((_a2 = Lampa.Notice) == null ? void 0 : _a2.show) === "function") Lampa.Notice.show(message);
        else if (typeof ((_b = Lampa.Notice) == null ? void 0 : _b.add) === "function") Lampa.Notice.add(message);
        else (_d = (_c = root.console) == null ? void 0 : _c.info) == null ? void 0 : _d.call(_c, "[Lampa Sync]", message);
      } catch {
      }
    };
    const log = (level, event, details = {}) => {
      var _a2;
      return (_a2 = logger == null ? void 0 : logger[level]) == null ? void 0 : _a2.call(logger, "watchlist.ui." + event, details);
    };
    const removalQueue = [];
    const queuedRemovalKeys = /* @__PURE__ */ new Set();
    let removalQueueRunning = false;
    let activeCardButton = null;
    let activeCardRevision = 0;
    let unsubscribeStatusChange = null;
    const pendingStatusEvents = [];
    const MAX_PENDING_STATUS_EVENTS = 32;
    function cardQueueKey(card) {
      var _a2;
      const ids = Object.keys((card == null ? void 0 : card.ids) || {}).sort().map((key2) => key2 + "=" + String(card.ids[key2])).join("|");
      return [
        (_a2 = card == null ? void 0 : card.id) != null ? _a2 : "",
        (card == null ? void 0 : card.media_type) || (card == null ? void 0 : card.type) || "",
        (card == null ? void 0 : card.source) || "",
        (card == null ? void 0 : card.year) || (card == null ? void 0 : card.release_date) || (card == null ? void 0 : card.first_air_date) || "",
        ids,
        (card == null ? void 0 : card.title) || (card == null ? void 0 : card.name) || ""
      ].join(":");
    }
    function cardsMatch(left, right) {
      var _a2, _b;
      if (left === right) return true;
      if (!left || !right) return false;
      const leftCatalog = ((_a2 = cardContext.resolve(left)) == null ? void 0 : _a2.catalog) || "";
      const rightCatalog = ((_b = cardContext.resolve(right)) == null ? void 0 : _b.catalog) || "";
      if (leftCatalog && rightCatalog && leftCatalog !== rightCatalog) return false;
      const leftFormat = String(left.media_type || left.type || "").toLowerCase();
      const rightFormat = String(right.media_type || right.type || "").toLowerCase();
      if (leftFormat && rightFormat && leftFormat !== rightFormat) return false;
      const leftIds = left.ids || {};
      const rightIds = right.ids || {};
      const sharedIds = Object.keys(leftIds).filter(
        (key2) => leftIds[key2] !== null && typeof leftIds[key2] !== "undefined" && leftIds[key2] !== "" && rightIds[key2] !== null && typeof rightIds[key2] !== "undefined" && rightIds[key2] !== ""
      );
      if (sharedIds.length) {
        return sharedIds.every((key2) => String(leftIds[key2]) === String(rightIds[key2]));
      }
      if (left.id === null || typeof left.id === "undefined" || right.id === null || typeof right.id === "undefined" || String(left.id) !== String(right.id)) return false;
      const leftSource = String(left.source || "").toLowerCase();
      const rightSource = String(right.source || "").toLowerCase();
      return !leftSource || !rightSource || leftSource === rightSource;
    }
    function getCurrentActiveButton() {
      var _a2, _b;
      if (!activeCardButton) return null;
      try {
        const liveButton = $(".full-start-new__buttons .lampa-sync-watchlist-button");
        if (liveButton == null ? void 0 : liveButton.length) {
          activeCardButton.button = liveButton;
          return liveButton;
        }
        const body = activeCardButton.body;
        const actions = (_a2 = body == null ? void 0 : body.find) == null ? void 0 : _a2.call(body, ".full-start-new__buttons");
        const bodyButton = (_b = actions == null ? void 0 : actions.find) == null ? void 0 : _b.call(actions, ".lampa-sync-watchlist-button");
        if (bodyButton == null ? void 0 : bodyButton.length) {
          activeCardButton.button = bodyButton;
          return bodyButton;
        }
      } catch (error) {
        log("debug", "active_card_button_lookup_failed", {
          message: String((error == null ? void 0 : error.message) || error).slice(0, 120)
        });
      }
      return activeCardButton.button;
    }
    function rememberPendingStatus(change) {
      if (!(change == null ? void 0 : change.card)) return;
      const existing = pendingStatusEvents.findIndex((entry) => cardsMatch(entry.card, change.card));
      const pending = {
        card: change.card,
        status: change.status || null,
        collection: change.collection || null,
        target: change.target || null
      };
      if (existing >= 0) pendingStatusEvents.splice(existing, 1, pending);
      else pendingStatusEvents.push(pending);
      while (pendingStatusEvents.length > MAX_PENDING_STATUS_EVENTS) pendingStatusEvents.shift();
    }
    function consumePendingStatus(card) {
      const index = pendingStatusEvents.findIndex((entry) => cardsMatch(entry.card, card));
      if (index < 0) return null;
      return pendingStatusEvents.splice(index, 1)[0];
    }
    function applyPendingStatus(card, button) {
      const change = consumePendingStatus(card);
      if (!change) return false;
      activeCardRevision += 1;
      render(button, change.status, "ready");
      log("info", "pending_card_status_applied", {
        collection: change.collection || "",
        status: change.status || null
      });
      return true;
    }
    function onStatusChanged(change) {
      if (!activeCardButton || !cardsMatch(activeCardButton.card, change == null ? void 0 : change.card)) {
        rememberPendingStatus(change);
        return;
      }
      const button = getCurrentActiveButton();
      if (!(button == null ? void 0 : button.length)) {
        rememberPendingStatus(change);
        return;
      }
      activeCardRevision += 1;
      render(button, change.status || null, "ready");
      log("info", "active_card_status_refreshed", {
        collection: change.collection || "",
        status: change.status || null
      });
    }
    function queueRemoval(card) {
      if (!card || !provider.getAccountId()) return;
      const key2 = cardQueueKey(card);
      if (queuedRemovalKeys.has(key2)) return;
      queuedRemovalKeys.add(key2);
      removalQueue.push({ card, key: key2 });
      void drainRemovalQueue();
    }
    async function drainRemovalQueue() {
      if (removalQueueRunning) return;
      removalQueueRunning = true;
      try {
        while (removalQueue.length) {
          const entry = removalQueue.shift();
          try {
            await handleManualRemoval(entry.card);
          } catch (error) {
            notify(tr("updateFailed") + String((error == null ? void 0 : error.message) || error).slice(0, 180));
            log("warn", "manual_removal_failed", {
              code: (error == null ? void 0 : error.code) || "",
              message: String((error == null ? void 0 : error.message) || error).slice(0, 180)
            });
          } finally {
            queuedRemovalKeys.delete(entry.key);
          }
        }
      } finally {
        removalQueueRunning = false;
        if (removalQueue.length) void drainRemovalQueue();
      }
    }
    async function removeFromLaterOnly(card, reason) {
      try {
        const result = await watchlist.removeFromLater(card);
        notify(tr("laterRemovedOnly"));
        log("info", "manual_later_removed_without_simkl_change", { reason, state: (result == null ? void 0 : result.state) || "" });
        return result;
      } catch (error) {
        notify(tr("laterRemoveFailed") + String((error == null ? void 0 : error.message) || error).slice(0, 180));
        log("warn", "manual_later_only_remove_failed", {
          reason,
          code: (error == null ? void 0 : error.code) || "",
          message: String((error == null ? void 0 : error.message) || error).slice(0, 180)
        });
        return null;
      }
    }
    async function handleManualRemoval(card) {
      if (!provider.getAccountId()) {
        notify(tr("disconnected"));
        return;
      }
      let target;
      try {
        target = await watchlist.getStatus(card);
      } catch (error) {
        log("warn", "manual_status_read_failed", {
          code: (error == null ? void 0 : error.code) || "",
          message: String((error == null ? void 0 : error.message) || error).slice(0, 180)
        });
        await removeFromLaterOnly(card, "simkl-status-read-failed");
        return;
      }
      if (target.state === "ambiguous") {
        await removeFromLaterOnly(card, "ambiguous-simkl-identity");
        return;
      }
      if (target.state === "unresolved") {
        await removeFromLaterOnly(card, "unresolved-lampa-identity");
        return;
      }
      if (target.state === "resolved" && target.status === "plantowatch") {
        await chooseRemovalAction(card, target);
        return;
      }
      try {
        await watchlist.removeFromLater(card);
        notify(tr("laterRemoved"));
      } catch (error) {
        notify(tr("laterRemoveFailed") + String((error == null ? void 0 : error.message) || error).slice(0, 180));
        log("warn", "manual_later_remove_failed", {
          code: (error == null ? void 0 : error.code) || "",
          message: String((error == null ? void 0 : error.message) || error).slice(0, 180)
        });
      }
    }
    function chooseRemovalAction(card, target) {
      return new Promise((resolve) => {
        var _a2, _b;
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          resolve();
        };
        const allowed = ((_a2 = provider.capabilities.statuses) == null ? void 0 : _a2[target.collection]) || [];
        const statuses = STATUS_ORDER.filter(
          (status) => status !== "plantowatch" && status !== target.status && allowed.includes(status)
        );
        const items = statuses.map((status) => ({
          template: "selectbox_icon",
          icon: simklStatusSvg(status),
          title: label(status),
          onSelect: async () => {
            try {
              await watchlist.setStatus(card, status);
              notify(tr("changed") + label(status) + ". " + tr("laterRemoved"));
            } catch (error) {
              notify(tr("updateFailed") + String((error == null ? void 0 : error.message) || error).slice(0, 180));
              log("warn", "manual_status_change_failed", {
                code: (error == null ? void 0 : error.code) || "",
                message: String((error == null ? void 0 : error.message) || error).slice(0, 180)
              });
            } finally {
              finish();
            }
          }
        }));
        items.push({
          template: "selectbox_icon",
          icon: simklStatusSvg("back"),
          title: tr("cancel"),
          onSelect: () => {
            finish();
          }
        });
        items.push({ title: "", separator: true });
        items.push({
          template: "selectbox_icon",
          icon: simklStatusSvg("remove"),
          title: tr("remove"),
          onSelect: async () => {
            await confirmRemove(card);
            finish();
          }
        });
        if (typeof ((_b = Lampa.Select) == null ? void 0 : _b.show) !== "function") {
          notify(tr("unknown"));
          finish();
          return;
        }
        Lampa.Select.show({
          title: tr("removeLaterTitle"),
          items,
          onBack: finish
        });
      });
    }
    function collectionForTarget(target, card) {
      var _a2, _b, _c, _d;
      if ((target == null ? void 0 : target.collection) && ((_a2 = provider.capabilities.statuses) == null ? void 0 : _a2[target.collection])) {
        return target.collection;
      }
      const context = cardContext.resolve(card);
      const catalogs = [
        (_b = target == null ? void 0 : target.normalized) == null ? void 0 : _b.catalog,
        (_c = target == null ? void 0 : target.context) == null ? void 0 : _c.catalog,
        context == null ? void 0 : context.catalog,
        card == null ? void 0 : card.lampa_sync_catalog,
        card == null ? void 0 : card.catalog,
        card == null ? void 0 : card.category
      ].map((value) => String(value || "").toLowerCase());
      for (const catalog of catalogs) {
        if (catalog === "anime" || catalog.includes("anime")) return "anime";
        if (catalog === "movie" || catalog === "movies" || catalog === "film" || catalog === "films") return "movies";
        if (catalog === "tv" || catalog === "show" || catalog === "shows" || catalog === "series") return "shows";
      }
      const format = String(((_d = target == null ? void 0 : target.normalized) == null ? void 0 : _d.mediaFormat) || (card == null ? void 0 : card.media_type) || (card == null ? void 0 : card.type) || "").toLowerCase();
      if (["movie", "movies", "film", "films"].includes(format)) return "movies";
      if (["tv", "show", "shows", "series", "tvshow", "tvshows"].includes(format)) return "shows";
      if (format === "anime") return "anime";
      return null;
    }
    function label(status) {
      return {
        watching: tr("watching"),
        plantowatch: tr("planned"),
        completed: tr("completed"),
        hold: tr("hold"),
        dropped: tr("dropped")
      }[status] || tr("button");
    }
    function render(button, status, mode = "ready") {
      if (!(button == null ? void 0 : button.length)) return;
      let icon = SIMKL_STATUS_ICONS.none;
      let text = tr("button");
      let title = tr("menu");
      if (mode === "loading") {
        icon = SIMKL_STATUS_ICONS.loading;
        text = tr("loading");
        title = text;
      } else if (mode === "disconnected") {
        icon = SIMKL_STATUS_ICONS.disconnected;
        title = tr("disconnected");
      } else if (mode === "ambiguous") {
        icon = SIMKL_STATUS_ICONS.error;
        title = tr("ambiguous");
      } else if (mode === "unknown") {
        icon = SIMKL_STATUS_ICONS.error;
        title = tr("unknown");
      } else if (mode === "error") {
        icon = SIMKL_STATUS_ICONS.error;
      } else if (status) {
        icon = SIMKL_STATUS_ICONS[status] || SIMKL_STATUS_ICONS.none;
        text = label(status);
        title = tr("current") + ": " + text;
      }
      button.attr("data-lampa-sync-status", status || mode || "none");
      button.attr("title", title);
      button.find("svg").html(icon);
      button.find("span").text(text);
    }
    function canonicalMediaFormat(value) {
      const format = String(value || "").toLowerCase().replace(/[\s_-]+/g, "");
      if (["movie", "movies", "film", "films"].includes(format)) return "movie";
      if (["tv", "show", "shows", "series", "tvshow", "tvshows"].includes(format)) return "tv";
      if (format === "anime") return "anime";
      return "";
    }
    function parentCategoryContext(event) {
      var _a2, _b;
      try {
        const stack = (_b = (_a2 = Lampa == null ? void 0 : Lampa.Activity) == null ? void 0 : _a2.all) == null ? void 0 : _b.call(_a2);
        if (!Array.isArray(stack) || stack.length < 2) return {};
        const currentIndex = (event == null ? void 0 : event.object) ? stack.lastIndexOf(event.object) : -1;
        const parentIndex = currentIndex > 0 ? currentIndex - 1 : stack.length - 2;
        const parent = stack[parentIndex];
        const component = String((parent == null ? void 0 : parent.component) || "").toLowerCase();
        if (!parent || !["category", "category_full"].includes(component)) return {};
        const url = String(parent.url || "").toLowerCase();
        const [path, query = ""] = url.split("?", 2);
        const params = new URLSearchParams(query);
        const excludedGenres = (params.get("without_genres") || "").split(",").filter(Boolean);
        const isTmdbAnimeFilter = component === "category_full" && parent.card_type === true && path === "discover/tv" && params.get("with_original_language") === "ja" && !excludedGenres.includes("16");
        const isAnime = url === "anime" || /^search\/anime(?:[/?#]|$)/.test(url) || /(?:^|[?&])cat=anime(?:&|$)/.test(url) || isTmdbAnimeFilter;
        return isAnime ? { catalog: "anime", source: parent.source || "cub" } : {};
      } catch {
        return {};
      }
    }
    function explicitCatalog(card, event) {
      var _a2, _b, _c, _d, _e, _f, _g;
      const parentContext = parentCategoryContext(event);
      if (parentContext.catalog) return parentContext.catalog;
      const activity = ((_a2 = event == null ? void 0 : event.object) == null ? void 0 : _a2.activity) || {};
      const activityObject = (event == null ? void 0 : event.object) || {};
      const media = ((_b = event == null ? void 0 : event.data) == null ? void 0 : _b.movie) || {};
      const hints = [
        card == null ? void 0 : card.lampa_sync_catalog,
        card == null ? void 0 : card.catalog,
        card == null ? void 0 : card.category,
        (_c = event == null ? void 0 : event.data) == null ? void 0 : _c.catalog,
        (_d = event == null ? void 0 : event.data) == null ? void 0 : _d.media_type,
        (_e = event == null ? void 0 : event.data) == null ? void 0 : _e.type,
        media.catalog,
        media.category,
        media.media_type,
        media.type,
        activity.catalog,
        (_f = activity.params) == null ? void 0 : _f.catalog,
        (_g = activity.params) == null ? void 0 : _g.category,
        activity.method,
        activity.media_type,
        activity.type,
        activity.component,
        activityObject.method,
        activityObject.media_type,
        activityObject.type,
        activityObject.component
      ].map((value) => String(value || "").toLowerCase());
      if (hints.some((value) => value === "anime" || value.includes("anime"))) return "anime";
      if (String((card == null ? void 0 : card.type) || "").toLowerCase() === "anime") return "anime";
      const ids = (card == null ? void 0 : card.ids) || {};
      if (ids.mal || ids.anidb || ids.anilist || ids.kitsu || ids.animeplanet || ids.anisearch) return "anime";
      if (hints.some((value) => ["movies", "movie", "film", "films"].includes(value))) return "movies";
      if (hints.some((value) => ["shows", "show", "tv", "series", "tvshow", "tvshows"].includes(value))) return "shows";
      if (media.first_air_date && !media.release_date) return "shows";
      if (media.release_date && !media.first_air_date) return "movies";
      return "";
    }
    function rememberContext(card, event) {
      var _a2, _b, _c;
      if (!card || typeof card !== "object") return;
      const parentContext = parentCategoryContext(event);
      const catalog = explicitCatalog(card, event);
      const activity = ((_a2 = event == null ? void 0 : event.object) == null ? void 0 : _a2.activity) || {};
      const activityObject = (event == null ? void 0 : event.object) || {};
      const media = ((_b = event == null ? void 0 : event.data) == null ? void 0 : _b.movie) || {};
      const source = card.source || card._source || ((_c = event == null ? void 0 : event.data) == null ? void 0 : _c.source) || media.source || activity.source || activityObject.source || parentContext.source || "lampa";
      const mediaFormat = canonicalMediaFormat(card.media_type) || canonicalMediaFormat(activity.method) || canonicalMediaFormat(activityObject.method) || canonicalMediaFormat(media.media_type) || (media.first_air_date && !media.release_date ? "tv" : media.release_date && !media.first_air_date ? "movie" : "") || canonicalMediaFormat(card.type) || canonicalMediaFormat(media.type) || "unknown";
      if (!catalog && source === "lampa" && mediaFormat === "unknown") return;
      cardContext.remember(card, { catalog: catalog || "unknown", source, mediaFormat });
    }
    async function refreshButton(card, button) {
      const activeRevision = (activeCardButton == null ? void 0 : activeCardButton.button) === button ? activeCardRevision : null;
      if (!provider.getAccountId()) {
        render(button, null, "disconnected");
        return;
      }
      render(button, null, "loading");
      try {
        const target = await watchlist.getStatus(card);
        if (activeRevision !== null && ((activeCardButton == null ? void 0 : activeCardButton.button) !== button || activeCardRevision !== activeRevision)) return;
        if (target.state === "resolved" || target.state === "not-found") render(button, target.status || null, "ready");
        else render(button, null, target.state === "ambiguous" ? "ambiguous" : "unknown");
      } catch (error) {
        if (activeRevision !== null && ((activeCardButton == null ? void 0 : activeCardButton.button) !== button || activeCardRevision !== activeRevision)) return;
        render(button, null, "error");
        log("warn", "status_read_failed", { code: error.code || "", message: String(error.message || "unknown").slice(0, 180) });
      }
    }
    async function openMenu(card, button) {
      var _a2, _b;
      if (!provider.getAccountId()) {
        notify(tr("disconnected"));
        render(button, null, "disconnected");
        return;
      }
      render(button, null, "loading");
      try {
        const target = await watchlist.getStatus(card);
        if (target.state === "ambiguous") {
          render(button, null, "ambiguous");
          notify(tr("ambiguous"));
          return;
        }
        if (target.state === "unresolved") {
          render(button, null, "unknown");
          notify(tr("unknown"));
          return;
        }
        const current = target.status || null;
        render(button, current, "ready");
        const collection = collectionForTarget(target, card);
        const allowed = ((_a2 = provider.capabilities.statuses) == null ? void 0 : _a2[collection]) || [];
        if (!allowed.length) {
          render(button, null, "unknown");
          notify(tr("unknown"));
          log("warn", "status_menu_collection_unresolved", {
            collection: target.collection || null,
            mediaFormat: ((_b = target.normalized) == null ? void 0 : _b.mediaFormat) || (card == null ? void 0 : card.media_type) || (card == null ? void 0 : card.type) || null
          });
          return;
        }
        const items = STATUS_ORDER.filter((status) => allowed.includes(status)).map((status) => ({
          template: "selectbox_icon",
          icon: simklStatusSvg(status),
          title: label(status),
          subtitle: current === status ? tr("current") : "",
          selected: current === status,
          onSelect: async () => {
            var _a3, _b2;
            render(button, null, "loading");
            try {
              const result = await watchlist.setStatus(card, status);
              render(button, result.status || status, "ready");
              let message = result.unchanged ? tr("current") + ": " + label(status) + "." : tr("changed") + label(status) + ".";
              if ((_a3 = result.local) == null ? void 0 : _a3.changed) message += " " + (status === "plantowatch" ? tr("laterAdded") : tr("laterRemoved"));
              else if ((_b2 = result.local) == null ? void 0 : _b2.error) message += " " + tr("laterSyncFailed") + result.local.error;
              notify(message);
            } catch (error) {
              render(button, current, "error");
              notify(tr("updateFailed") + String(error.message || error).slice(0, 180));
              log("warn", "status_update_failed", { code: error.code || "", message: String(error.message || error).slice(0, 180) });
            }
          }
        }));
        if (current) {
          items.push({
            template: "selectbox_icon",
            icon: simklStatusSvg("remove"),
            title: tr("remove"),
            onSelect: () => confirmRemove(card, button, current)
          });
        }
        Lampa.Select.show({ title: tr("menu"), items });
      } catch (error) {
        render(button, null, "error");
        notify(tr("readFailed") + String(error.message || error).slice(0, 180));
        log("warn", "status_menu_failed", { message: String(error.message || error).slice(0, 180) });
      }
    }
    function confirmRemove(card, button = null, previousStatus = null) {
      return new Promise((resolve) => {
        var _a2;
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          resolve();
        };
        if (!((_a2 = Lampa.Modal) == null ? void 0 : _a2.open) || !$) {
          notify(tr("removeTitle"));
          finish();
          return;
        }
        const content = $('<div style="line-height:1.5;padding:.5em 0"></div>').text(tr("removeDescription"));
        Lampa.Modal.open({
          title: tr("removeTitle"),
          html: content,
          size: "medium",
          mask: true,
          onBack: () => {
            var _a3, _b;
            (_b = (_a3 = Lampa.Modal).close) == null ? void 0 : _b.call(_a3);
            finish();
          },
          buttons: [
            { name: tr("cancel"), onSelect: () => {
              var _a3, _b;
              (_b = (_a3 = Lampa.Modal).close) == null ? void 0 : _b.call(_a3);
              finish();
            } },
            {
              name: tr("confirm"),
              onSelect: async () => {
                var _a3, _b, _c;
                (_b = (_a3 = Lampa.Modal).close) == null ? void 0 : _b.call(_a3);
                if (button) render(button, null, "loading");
                try {
                  const result = await watchlist.removeFromSimkl(card);
                  if (button) render(button, null, "ready");
                  if ((_c = result.local) == null ? void 0 : _c.error) {
                    notify(tr("remove") + ". " + tr("removeLocalSyncFailed") + result.local.error);
                  } else {
                    notify(tr("remove") + ". " + tr("laterRemoved"));
                  }
                } catch (error) {
                  if (button) render(button, previousStatus, "error");
                  notify(tr("removeFailed") + String(error.message || error).slice(0, 180));
                  log("warn", "library_remove_failed", {
                    code: (error == null ? void 0 : error.code) || "",
                    message: String((error == null ? void 0 : error.message) || error).slice(0, 180)
                  });
                } finally {
                  finish();
                }
              }
            }
          ]
        });
      });
    }
    function onFull(event) {
      var _a2;
      if (!event) return;
      const card = (_a2 = event.data) == null ? void 0 : _a2.movie;
      if (event.type === "start") {
        activeCardButton = null;
        activeCardRevision += 1;
        rememberContext(card, event);
        return;
      }
      if (event.type !== "complite" || !card || !$) return;
      try {
        const body = event.body;
        if (!(body == null ? void 0 : body.find)) return;
        const actions = body.find(".full-start-new__buttons");
        if (!actions.length) return;
        const existingButton = actions.find(".lampa-sync-watchlist-button");
        if (existingButton.length) {
          activeCardButton = { card, button: existingButton, body };
          activeCardRevision += 1;
          refreshButton(card, existingButton);
          applyPendingStatus(card, existingButton);
          return;
        }
        const button = $(
          '<div class="full-start__button selector lampa-sync-watchlist-button"><svg viewBox="0 0 24 24" aria-hidden="true"></svg><span></span></div>'
        );
        activeCardButton = { card, button, body };
        activeCardRevision += 1;
        render(button, null, provider.getAccountId() ? "loading" : "disconnected");
        button.on("hover:enter", () => openMenu(card, button));
        const favoriteButton = actions.find(".button--book").last();
        if (favoriteButton.length) favoriteButton.after(button);
        else actions.append(button);
        refreshButton(card, button);
        applyPendingStatus(card, button);
      } catch (error) {
        log("warn", "button_install_failed", { message: String(error.message || error).slice(0, 180) });
      }
    }
    let listenerRegistered = false;
    let removalInterceptor = null;
    function start() {
      var _a2, _b, _c;
      if (!((_a2 = Lampa == null ? void 0 : Lampa.Listener) == null ? void 0 : _a2.follow) || listenerRegistered) return;
      removalInterceptor = createRemovalInterceptor(queueRemoval);
      unsubscribeStatusChange = ((_b = watchlist.onStatusChange) == null ? void 0 : _b.call(watchlist, onStatusChanged)) || null;
      const removalInterception = ((_c = removalInterceptor == null ? void 0 : removalInterceptor.start) == null ? void 0 : _c.call(removalInterceptor)) === true;
      if (!removalInterception) {
        log("error", "removal_interception_unavailable", { reason: "Lampa Favorite API is incomplete" });
      }
      Lampa.Listener.follow("full", onFull);
      listenerRegistered = true;
      log("info", "initialized", { provider: "simkl", removalInterception });
    }
    function stop() {
      var _a2, _b;
      if (listenerRegistered) {
        try {
          (_b = (_a2 = Lampa.Listener).remove) == null ? void 0 : _b.call(_a2, "full", onFull);
        } catch {
        }
        listenerRegistered = false;
      }
      removalInterceptor == null ? void 0 : removalInterceptor.stop();
      removalInterceptor = null;
      unsubscribeStatusChange == null ? void 0 : unsubscribeStatusChange();
      unsubscribeStatusChange = null;
      activeCardButton = null;
      activeCardRevision += 1;
      pendingStatusEvents.length = 0;
      removalQueue.length = 0;
      queuedRemovalKeys.clear();
    }
    function rememberCatalogResults(cards, catalog, source = "unknown") {
      if (!Array.isArray(cards) || !catalog) return 0;
      let count = 0;
      for (const card of cards) {
        if (!card || typeof card !== "object") continue;
        cardContext.remember(card, {
          catalog,
          source,
          mediaFormat: card.media_type || card.type || "unknown"
        });
        count += 1;
      }
      return count;
    }
    return Object.freeze({ id: "watchlist-ui", start, stop, rememberCatalogResults });
  }

  // src/providers/simkl/favorites-repository.js
  var COLLECTIONS4 = ["movies", "shows", "anime"];
  var MEDIA_TYPES = { movies: "movies", tv: "shows", anime: "anime" };
  function object(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function invalid(message) {
    const error = new Error(message);
    error.code = "SIMKL_FAVORITES_INVALID_RESPONSE";
    return error;
  }
  function rows(value, name) {
    var _a, _b;
    const result = Array.isArray(value) ? value : (_b = (_a = value == null ? void 0 : value[name]) != null ? _a : value == null ? void 0 : value.lists) != null ? _b : value == null ? void 0 : value.items;
    if (!Array.isArray(result)) throw invalid("Simkl returned an invalid favorites " + name + " response");
    return result;
  }
  function rejectPremium(value) {
    if ((value == null ? void 0 : value.error) === "premium_only" || (value == null ? void 0 : value.code) === "premium_only") {
      const error = new Error("Simkl Favorites require PRO/VIP");
      error.code = "SIMKL_FAVORITES_PREMIUM_ONLY";
      throw error;
    }
    if (!object(value) && !Array.isArray(value)) throw invalid("Simkl returned an invalid favorites response");
  }
  function pageCount(value, fallback) {
    var _a, _b, _c, _d, _e;
    const pages = Number((_e = (_d = (_c = (_a = value == null ? void 0 : value.pagination) == null ? void 0 : _a.total_pages) != null ? _c : (_b = value == null ? void 0 : value.pagination) == null ? void 0 : _b.pages) != null ? _d : value == null ? void 0 : value.total_pages) != null ? _e : value == null ? void 0 : value.pages);
    return Number.isInteger(pages) && pages > 0 ? pages : fallback;
  }
  function createSimklFavoritesRepository({ provider, activitiesProvider = null, now = () => Date.now() } = {}) {
    if (!provider || typeof provider.request !== "function" || typeof provider.getAccountId !== "function") {
      throw new TypeError("Simkl provider adapter is required");
    }
    function accountId() {
      const id = String(provider.getAccountId() || "");
      if (!id) throw new Error("Simkl account is not available");
      return id;
    }
    function assertAccount(expected) {
      if (accountId() !== expected) {
        const error = new Error("Simkl account changed during favorites request");
        error.code = "ACCOUNT_CONTEXT_CHANGED";
        throw error;
      }
    }
    async function getActivities(force = false) {
      const expected = accountId();
      if (activitiesProvider == null ? void 0 : activitiesProvider.getActivities) {
        const value2 = await activitiesProvider.getActivities(force);
        assertAccount(expected);
        return value2;
      }
      const value = await provider.request("GET", "/sync/activities", null, { cacheKey: "activities", cacheTtlMs: force ? 0 : 2e4, retryReadOnce: true });
      assertAccount(expected);
      rejectPremium(value);
      if (!object(value)) throw invalid("Simkl returned an invalid activities response");
      return value;
    }
    async function getFavoriteLists(expected = accountId()) {
      const id = expected;
      const result = [];
      let page = 1;
      let expectedPages = Infinity;
      while (page <= expectedPages) {
        const value = await provider.request("GET", "/lists/user/" + encodeURIComponent(id) + "?limit=500&page=" + page, null, {
          cacheKey: null,
          retryReadOnce: true
        });
        assertAccount(id);
        rejectPremium(value);
        const current = rows(value, "lists");
        for (const list of current) {
          if (!object(list) || String(list.type || "").toLowerCase() !== "favorite") continue;
          const mediaType = String(list.media_type || list.mediaType || "").toLowerCase();
          const collection = MEDIA_TYPES[mediaType];
          if (collection) result.push({ ...list, media_type: collection, _provider_media_type: mediaType });
        }
        expectedPages = Math.min(expectedPages, pageCount(value, current.length >= 500 ? page + 1 : page));
        if (!current.length || page >= expectedPages) break;
        page += 1;
      }
      if (!result.length) return result;
      return result;
    }
    async function getListItems(list, expected = accountId()) {
      var _a;
      const id = (_a = list == null ? void 0 : list.id) != null ? _a : list == null ? void 0 : list.list_id;
      if (id === null || typeof id === "undefined" || id === "") throw invalid("Simkl favorite list has no id");
      const mediaType = String(list._provider_media_type || list.media_type || list.mediaType || "").toLowerCase();
      const collection = MEDIA_TYPES[mediaType] || (COLLECTIONS4.includes(mediaType) ? mediaType : "");
      if (!collection) throw invalid("Simkl favorite list has no supported media type");
      const result = [];
      let page = 1;
      let expectedPages = Infinity;
      while (page <= expectedPages) {
        const value = await provider.request("GET", "/lists/" + encodeURIComponent(String(id)) + "?limit=500&page=" + page, null, {
          cacheKey: null,
          retryReadOnce: true
        });
        assertAccount(expected);
        rejectPremium(value);
        const current = rows(value, "items");
        if (current.some((item) => !object(item) || !object(item.ids) || item.ids.simkl_id === null || typeof item.ids.simkl_id === "undefined")) {
          throw invalid("Simkl returned a malformed favorites item");
        }
        result.push(...current.map((item) => ({ ...item, _collection: collection })));
        expectedPages = Math.min(expectedPages, pageCount(value, current.length >= 500 ? page + 1 : page));
        if (!current.length || page >= expectedPages) break;
        page += 1;
      }
      return result;
    }
    async function getSnapshot() {
      const expected = accountId();
      const lists = await getFavoriteLists(expected);
      assertAccount(expected);
      const byCollection = Object.fromEntries(COLLECTIONS4.map((collection) => [collection, []]));
      for (const list of lists) {
        assertAccount(expected);
        const collection = list.media_type || list.mediaType;
        if (!COLLECTIONS4.includes(collection)) throw invalid("Simkl favorite list has an invalid media type");
        const items = await getListItems(list, expected);
        assertAccount(expected);
        byCollection[collection].push(...items);
      }
      return byCollection;
    }
    function payload(items) {
      const result = { movies: [], shows: [], anime: [] };
      for (const item of items) if (COLLECTIONS4.includes(item.collection)) result[item.collection].push(item.body);
      return result;
    }
    async function mutate(method, items) {
      const expected = accountId();
      if (!Array.isArray(items)) throw invalid("Simkl favorites mutation items must be an array");
      const result = method === "add" ? { added: 0, updated: 0, existing: 0, not_found: [], wrong_type: [], lists: {} } : { deleted: 0, not_found: [], lists: {} };
      for (let offset = 0; offset < items.length; offset += 1e3) {
        const grouped = payload(items.slice(offset, offset + 1e3));
        const count = COLLECTIONS4.reduce((total, collection) => total + grouped[collection].length, 0);
        if (!count) continue;
        const response = await provider.request("POST", method === "add" ? "/lists/favorites" : "/lists/favorites/remove", grouped, { deduplicate: false });
        assertAccount(expected);
        rejectPremium(response);
        if (!object(response) || !Object.keys(response).length || response.error || response.status === 429 || !object(response.lists) || !Array.isArray(response.not_found)) {
          throw invalid("Simkl returned an invalid favorites mutation response");
        }
        if (method === "add") {
          if (!Number.isInteger(response.added) || !Number.isInteger(response.updated) || !Number.isInteger(response.existing) || !Array.isArray(response.wrong_type) || response.not_found.length || response.wrong_type.length) {
            throw invalid("Simkl rejected a favorites add mutation");
          }
          result.added += response.added;
          result.updated += response.updated;
          result.existing += response.existing;
          result.not_found.push(...response.not_found);
          result.wrong_type.push(...response.wrong_type);
        } else {
          if (!Number.isInteger(response.deleted)) throw invalid("Simkl returned an invalid favorites remove response");
          result.deleted += response.deleted;
          result.not_found.push(...response.not_found);
        }
        result.lists = response.lists;
      }
      return result;
    }
    return Object.freeze({ getActivities, getFavoriteLists, getListItems, getSnapshot, add: (items) => mutate("add", items), remove: (items) => mutate("remove", items), now });
  }

  // src/features/likes/likes-sync.js
  var COLLECTIONS5 = ["movies", "shows", "anime"];
  var STATE_KEY = "lampa_sync_likes_sync_v1";
  var SUPPORTED_IDS = /* @__PURE__ */ new Set(["tmdb", "imdb", "tvdb", "mal", "anidb", "anilist", "kitsu"]);
  function object2(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function idOf(ids) {
    var _a;
    const value = (_a = ids == null ? void 0 : ids.simkl) != null ? _a : ids == null ? void 0 : ids.simkl_id;
    return value === null || typeof value === "undefined" || value === "" ? "" : String(value);
  }
  function titleOf(item) {
    return String((item == null ? void 0 : item.title) || (item == null ? void 0 : item.name) || "").trim();
  }
  function yearOf3(item) {
    var _a, _b, _c, _d;
    return Number.parseInt((item == null ? void 0 : item.year) || ((_b = (_a = item == null ? void 0 : item.release_date) == null ? void 0 : _a.slice) == null ? void 0 : _b.call(_a, 0, 4)) || ((_d = (_c = item == null ? void 0 : item.first_air_date) == null ? void 0 : _c.slice) == null ? void 0 : _d.call(_c, 0, 4)), 10) || null;
  }
  function external(ids) {
    return Object.fromEntries(Object.entries(ids || {}).filter(([name, value]) => SUPPORTED_IDS.has(name.toLowerCase()) && value !== null && typeof value !== "undefined" && value !== "").map(([name, value]) => [name.toLowerCase(), String(value)]));
  }
  function validAnimeType(value) {
    const type = String(value || "").toLowerCase();
    return type === "movie" || type === "tv";
  }
  function retryableError(error) {
    const status = Number(error == null ? void 0 : error.status) || 0;
    const text = String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || (error == null ? void 0 : error.message) || "");
    if (status === 429 || /user_limit_exceeded|rate[_ -]?limit(?:ed)?|quota/i.test(text)) return false;
    return status === 0 || status === 408 || status === 425 || status >= 500;
  }
  function remoteEntry(item, collection) {
    const media = { ...item };
    delete media._collection;
    delete media._provider_media_type;
    const key2 = collection === "movies" ? "movie" : collection === "shows" ? "show" : "anime";
    return { [key2]: media, ...collection === "anime" ? { anime_type: item.anime_type } : {} };
  }
  function remoteIdentity(item, collection) {
    if (collection === "anime" && !validAnimeType(item.anime_type)) return null;
    return { provider: { id: idOf(item.ids), collection }, externalIds: external(item.ids), title: titleOf(item), year: yearOf3(item), mediaFormat: collection === "movies" || collection === "anime" && String(item.anime_type).toLowerCase() === "movie" ? "movie" : "tv", animeType: collection === "anime" ? item.anime_type : null };
  }
  function key(identity) {
    return identity.provider.collection + ":" + (identity.provider.id || Object.entries(identity.externalIds || {}).sort().map(([k, v]) => k + "=" + v).join("&") + ":" + identity.title.toLowerCase() + ":" + String(identity.year || ""));
  }
  function createLikesSyncFeature({ provider, repository, favorites, cardContext, mediaResolver, storage, logger = null, now = () => Date.now() } = {}) {
    if (!(provider == null ? void 0 : provider.getAccountId) || !(repository == null ? void 0 : repository.getSnapshot) || !(favorites == null ? void 0 : favorites.get) || !(cardContext == null ? void 0 : cardContext.resolve) || !(mediaResolver == null ? void 0 : mediaResolver.resolve) || !(storage == null ? void 0 : storage.get) || !(storage == null ? void 0 : storage.set)) throw new TypeError("Likes sync dependencies are required");
    let started = false, inFlight = null, queued = false, queuedForceRemote = false, unsubscribe = null;
    let internalWrites = 0;
    function account() {
      return String(provider.getAccountId() || "");
    }
    function assertAccount(expected) {
      if (account() !== expected) {
        const error = new Error("Simkl account changed during likes synchronization");
        error.code = "ACCOUNT_CONTEXT_CHANGED";
        throw error;
      }
    }
    function state() {
      const value = storage.get(STATE_KEY, null);
      return object2(value) && String(value.account_id || "") === account() ? value : { account_id: account(), initialized: false, remote_activity: null, baseline: {}, remote: {} };
    }
    function save(value, expected = account()) {
      assertAccount(expected);
      value.account_id = expected;
      storage.set(STATE_KEY, value);
    }
    function localCards() {
      return favorites.get("like").map((card) => {
        const context = cardContext.resolve(card);
        return { card, context, normalized: normalizeLampaCard(card, context) };
      });
    }
    function localIdentity(entry) {
      var _a;
      const catalog = entry.normalized.catalog;
      if (!COLLECTIONS5.includes(catalog)) return { state: "unresolved", reason: "catalog-ambiguous" };
      const ids = entry.normalized.ids;
      const rawAnimeType = entry.card.anime_type || ((_a = entry.context) == null ? void 0 : _a.mediaFormat) || entry.normalized.mediaFormat;
      const animeType = catalog === "anime" && validAnimeType(rawAnimeType) ? String(rawAnimeType).toLowerCase() : null;
      if (catalog === "anime" && !validAnimeType(animeType)) return { state: "unresolved", reason: "anime-type-invalid" };
      return { state: "candidate", identity: { provider: { id: idOf(ids) || null, collection: catalog }, externalIds: external(ids), title: entry.normalized.title, year: entry.normalized.year, mediaFormat: entry.normalized.mediaFormat, animeType } };
    }
    function body(identity, item) {
      return { ids: { ...external(identity.externalIds), ...identity.provider.id ? { simkl_id: identity.provider.id } : {} }, title: (item == null ? void 0 : item.title) || identity.title, year: (item == null ? void 0 : item.year) || identity.year };
    }
    function report(level, event, details = {}) {
      var _a;
      (_a = logger == null ? void 0 : logger[level]) == null ? void 0 : _a.call(logger, "likes." + event, details);
    }
    function canonicalRemoteRows(snapshot) {
      return COLLECTIONS5.flatMap((collection) => (snapshot[collection] || []).map((value) => {
        const wrapped = object2(value == null ? void 0 : value.item);
        const item = wrapped ? value.item : value;
        const identity = (value == null ? void 0 : value.identity) || remoteIdentity(item, collection);
        if (!identity) return { ...wrapped ? value : {}, item, identity: null, unresolved: (value == null ? void 0 : value.unresolved) || "anime-type-invalid" };
        return { ...wrapped ? value : {}, item, identity, key: (value == null ? void 0 : value.key) || key(identity) };
      }));
    }
    async function readRemote(expected) {
      const snapshot = await repository.getSnapshot();
      assertAccount(expected);
      return Object.fromEntries(COLLECTIONS5.map((collection) => [collection, (snapshot[collection] || []).map((item) => {
        const identity = remoteIdentity(item, collection);
        return identity ? { item, identity, key: key(identity) } : { item, identity: null, unresolved: "anime-type-invalid" };
      })]));
    }
    function canonicalLocal(previous, current) {
      const candidates = [...canonicalRemoteRows(current), ...canonicalRemoteRows(previous)].filter((row) => row.identity);
      const unique = [...new Map(candidates.map((row) => [row.identity.provider.collection + ":" + (row.key || ""), row])).values()];
      return localCards().map((entry) => {
        const result = localIdentity(entry);
        if (result.state !== "candidate") return { ...entry, unresolved: result.reason };
        if (result.identity.provider.id) {
          const sameId = unique.filter((row) => row.identity.provider.id === result.identity.provider.id);
          if (sameId.some((row) => row.identity.provider.collection !== result.identity.provider.collection)) return { ...entry, unresolved: "catalog-mismatch" };
          return { ...entry, identity: result.identity, key: key(result.identity), card: entry.card };
        }
        const scoped = unique.filter((row) => row.identity.provider.collection === result.identity.provider.collection);
        if (result.identity.provider.collection === "shows") {
          const exactExternalMatches = scoped.filter((row) => Object.entries(result.identity.externalIds || {}).some(([namespace, value]) => {
            var _a, _b;
            return ["tmdb", "tvdb"].includes(namespace) && ((_a = row.identity.externalIds) == null ? void 0 : _a[namespace]) !== null && typeof ((_b = row.identity.externalIds) == null ? void 0 : _b[namespace]) !== "undefined" && String(row.identity.externalIds[namespace]).trim() === String(value).trim();
          }));
          if (exactExternalMatches.length === 1) {
            const remote = exactExternalMatches[0];
            return { ...entry, identity: remote.identity, key: remote.key, canonical: remote, card: entry.card };
          }
          if (exactExternalMatches.length > 1) {
            return { ...entry, identity: result.identity, unresolved: "ambiguous:external-id" };
          }
        }
        const match = resolveMediaIdentity(result.identity, scoped.map((row) => row.identity));
        if (match.state === "resolved") {
          const remote = scoped.find((row) => row.identity === match.candidate);
          return { ...entry, identity: remote.identity, key: remote.key, canonical: remote, card: entry.card };
        }
        if (match.state === "ambiguous") return { ...entry, identity: result.identity, unresolved: "ambiguous:" + (match.method || "identity") };
        const otherCollections = [...new Set(unique.map((row) => row.identity.provider.collection).filter((value) => value !== result.identity.provider.collection))];
        for (const collection of otherCollections) {
          const peers = unique.filter((row) => row.identity.provider.collection === collection);
          const alternateTarget = { ...result.identity, provider: { ...result.identity.provider, collection } };
          const alternateMatch = resolveMediaIdentity(alternateTarget, peers.map((row) => row.identity));
          if (alternateMatch.state === "resolved" || alternateMatch.state === "ambiguous") return { ...entry, identity: result.identity, unresolved: "catalog-mismatch" };
        }
        const supported = Object.fromEntries(Object.entries(result.identity.externalIds || {}).filter(([name]) => SUPPORTED_IDS.has(name)));
        if (!Object.keys(supported).length) return { ...entry, identity: result.identity, unresolved: "not-found:" + (match.method || "identity") };
        const fallback = { ...result.identity, externalIds: supported };
        return { ...entry, identity: fallback, key: key(fallback), fallback: true, card: entry.card };
      });
    }
    function mapRows(rows2) {
      return new Map(rows2.filter((row) => row.key).map((row) => [row.key, row]));
    }
    function waitForNativeState(wanted, card, action, expected) {
      if (typeof favorites.onStateChange !== "function") return Promise.reject(new Error("Lampa Favorite state confirmation is unavailable"));
      return new Promise((resolve, reject) => {
        let done = false;
        let timer = null;
        let unsubscribe2 = null;
        const finish = (error) => {
          if (done) return;
          done = true;
          if (timer) clearTimeout(timer);
          unsubscribe2 == null ? void 0 : unsubscribe2();
          error ? reject(error) : resolve();
        };
        const confirmed = () => favorites.get("like").some((item) => item === card || (card == null ? void 0 : card.id) !== null && typeof (card == null ? void 0 : card.id) !== "undefined" && String(item == null ? void 0 : item.id) === String(card.id));
        let actionDone = false;
        let stateDone = false;
        const check = () => {
          try {
            assertAccount(expected);
          } catch (error) {
            finish(error);
            return;
          }
          if (confirmed() === wanted) stateDone = true;
          if (actionDone && stateDone) finish();
        };
        unsubscribe2 = favorites.onStateChange(() => check());
        timer = setTimeout(() => finish(Object.assign(new Error("Lampa favorite state confirmation timed out"), { code: "LAMPA_FAVORITE_CONFIRMATION_TIMEOUT" })), 1e4);
        Promise.resolve().then(action).then(() => {
          assertAccount(expected);
          actionDone = true;
          check();
        }).catch((error) => finish(error));
      });
    }
    async function importRows(rows2, expected) {
      for (const row of rows2) {
        const entry = remoteEntry(row.item, row.identity.provider.collection);
        internalWrites += 1;
        try {
          const card = await mediaResolver.resolve(entry, row.identity.provider.collection, { candidates: [entry] });
          assertAccount(expected);
          if (!card || card.id === null || typeof card.id === "undefined") throw new Error("Resolved Lampa card has no stable id");
          await waitForNativeState(true, card, () => Promise.resolve(favorites.add(card, "like")), expected);
        } finally {
          internalWrites -= 1;
        }
      }
    }
    async function removeRows(rows2, expected) {
      for (const row of rows2) {
        const card = row.card;
        if (!card) continue;
        internalWrites += 1;
        try {
          await waitForNativeState(false, card, () => Promise.resolve(favorites.remove(card, "like")), expected);
        } finally {
          internalWrites -= 1;
        }
      }
    }
    async function runReconcile(forceRemote, expected) {
      const old = state();
      const previous = old.remote || {};
      const remote = forceRemote || !old.initialized ? await readRemote(expected) : previous;
      const canonical = canonicalLocal(previous, remote);
      const remoteCanonical = canonicalRemoteRows(remote);
      const unresolved = [...canonical.filter((row) => row.unresolved), ...remoteCanonical.filter((row) => row.unresolved)];
      const local = mapRows(canonical);
      const remoteRows = mapRows(remoteCanonical);
      const baseline = new Map(Object.entries(old.baseline || {}));
      const toAddRemote = [], toRemoveRemote = [], toAddLocal = [], toRemoveLocal = [], conflicts = [];
      const all = /* @__PURE__ */ new Set([...baseline.keys(), ...local.keys(), ...remoteRows.keys()]);
      for (const k of all) {
        const was = baseline.has(k), hasLocal = local.has(k), hasRemote = remoteRows.has(k);
        if (!old.initialized) {
          if (hasLocal && !hasRemote) toAddRemote.push(local.get(k));
          else if (hasRemote && !hasLocal) toAddLocal.push(remoteRows.get(k));
          continue;
        }
        const localChanged = hasLocal !== was, remoteChanged = hasRemote !== was;
        if (localChanged && remoteChanged && hasLocal !== hasRemote) conflicts.push({ key: k, reason: "opposite-concurrent-edits" });
        else if (localChanged && hasLocal !== hasRemote) (hasLocal ? toAddRemote : toRemoveRemote).push(local.get(k) || remoteRows.get(k));
        else if (remoteChanged && hasLocal !== hasRemote) (hasRemote ? toAddLocal : toRemoveLocal).push(hasRemote ? remoteRows.get(k) : local.get(k));
      }
      const blockedKeys = new Set(conflicts.map((row) => row.key).filter(Boolean));
      for (const row of unresolved) {
        if (!row.identity) continue;
        const ids = row.identity.externalIds || {};
        for (const candidate of remoteCanonical) {
          if (!candidate.identity) continue;
          const sameShowsExternalId = row.identity.provider.collection === "shows" && candidate.identity.provider.collection === "shows" && Object.entries(ids).some(([name, value]) => {
            var _a, _b;
            return ["tmdb", "tvdb"].includes(name) && ((_a = candidate.identity.externalIds) == null ? void 0 : _a[name]) !== null && typeof ((_b = candidate.identity.externalIds) == null ? void 0 : _b[name]) !== "undefined" && String(candidate.identity.externalIds[name]).trim() === String(value).trim();
          });
          if (sameShowsExternalId) {
            blockedKeys.add(candidate.key);
            continue;
          }
          if (candidate.identity.provider.collection === row.identity.provider.collection) continue;
          const sameProviderId = row.identity.provider.id && candidate.identity.provider.id && row.identity.provider.id === candidate.identity.provider.id;
          const sameExternalId = Object.entries(ids).some(([name, value]) => {
            var _a;
            return ((_a = candidate.identity.externalIds) == null ? void 0 : _a[name]) && String(candidate.identity.externalIds[name]) === String(value);
          });
          if (sameProviderId || sameExternalId) blockedKeys.add(candidate.key);
        }
      }
      const blocked = [...unresolved, ...conflicts];
      if (blocked.length) {
        report("warn", "reconcile_partial", { unresolved: unresolved.length, conflicts: conflicts.length });
      }
      const allowed = (row) => row && !row.unresolved && !blockedKeys.has(row.key);
      const filterRows = (rows2) => rows2.filter(allowed);
      const safeToAddRemote = filterRows(toAddRemote);
      const safeToRemoveRemote = filterRows(toRemoveRemote);
      const safeToAddLocal = filterRows(toAddLocal);
      const safeToRemoveLocal = filterRows(toRemoveLocal);
      for (const method of ["add", "remove"]) {
        const rows2 = method === "add" ? safeToAddRemote : safeToRemoveRemote;
        const batch = rows2.filter((row) => row == null ? void 0 : row.identity).map((row) => ({ collection: row.identity.provider.collection, body: body(row.identity, row.normalized || row.item), animeType: row.identity.animeType || null }));
        if (batch.length) {
          await repository[method](batch);
          assertAccount(expected);
        }
      }
      await importRows(safeToAddLocal.filter(Boolean), expected);
      await removeRows(safeToRemoveLocal.filter((row) => row == null ? void 0 : row.card), expected);
      const changed = safeToAddRemote.length || safeToRemoveRemote.length || safeToAddLocal.length || safeToRemoveLocal.length;
      const verified = changed ? await readRemote(expected) : remote;
      const afterLocal = mapRows(canonicalLocal(verified, verified));
      const afterRemote = mapRows(canonicalRemoteRows(verified));
      const verifiedUnresolved = canonicalRemoteRows(verified).some((row) => row.unresolved) || canonicalLocal(verified, verified).some((row) => row.unresolved);
      const comparableLocal = [...afterLocal.keys()].filter((k) => afterRemote.has(k));
      if (!verifiedUnresolved && (afterLocal.size !== afterRemote.size || [...afterLocal.keys()].some((k) => !afterRemote.has(k)))) return { state: "verification-failed", unresolved: blocked };
      const nextBaseline = {};
      for (const k of comparableLocal) nextBaseline[k] = true;
      save({ initialized: true, remote_activity: old.remote_activity, baseline: nextBaseline, remote: verified, checked_at: new Date(now()).toISOString() }, expected);
      const safeChanges = safeToAddRemote.length + safeToRemoveRemote.length + safeToAddLocal.length + safeToRemoveLocal.length;
      return { state: blocked.length || verifiedUnresolved ? safeChanges ? "partial" : conflicts.length ? "conflict" : "unresolved" : "complete", unresolved: blocked, addedRemote: safeToAddRemote.length, removedRemote: safeToRemoveRemote.length, imported: safeToAddLocal.length, removedLocal: safeToRemoveLocal.length };
    }
    async function reconcile({ forceRemote = false } = {}) {
      const expected = account();
      if (!expected) return { state: "disconnected" };
      if (inFlight) {
        queued = true;
        queuedForceRemote = queuedForceRemote || forceRemote;
        return inFlight;
      }
      inFlight = runReconcile(forceRemote, expected).catch((error) => {
        report("warn", "reconcile_failed", { code: error.code || "", status: error.status || 0 });
        return { state: "failed", error };
      });
      const result = await inFlight;
      inFlight = null;
      if (queued) {
        const nextForce = queuedForceRemote;
        queued = false;
        queuedForceRemote = false;
        return reconcile({ forceRemote: nextForce });
      }
      return result;
    }
    async function poll({ refreshActivities = false } = {}) {
      var _a, _b, _c, _d;
      if (!((_a = provider.isConnected) == null ? void 0 : _a.call(provider))) return { state: "disconnected" };
      try {
        const expected = account();
        const current = state();
        const activities = await repository.getActivities(refreshActivities);
        assertAccount(expected);
        const timestamp = (_d = (_c = (_b = activities == null ? void 0 : activities.custom_lists) == null ? void 0 : _b.lists) == null ? void 0 : _c.favorites) != null ? _d : null;
        const result = await reconcile({ forceRemote: !current.initialized || timestamp === null || timestamp !== current.remote_activity });
        assertAccount(expected);
        if (result.state === "complete") {
          const saved = state();
          saved.remote_activity = timestamp;
          save(saved, expected);
        }
        return result;
      } catch (error) {
        report("warn", "poll_failed", { code: error.code || "", status: error.status || 0 });
        return { state: "failed", error };
      }
    }
    let pendingUserChange = false;
    let pendingUserChangeAt = 0;
    function onFavoriteEvent(event) {
      if (internalWrites) return;
      const eventType = String((event == null ? void 0 : event.type) || "").toLowerCase();
      const where = String((event == null ? void 0 : event.where) || (event == null ? void 0 : event.group) || (event == null ? void 0 : event.category) || (eventType && !["add", "remove"].includes(eventType) ? eventType : "")).toLowerCase();
      if (where && where !== "like") return;
      pendingUserChange = true;
      pendingUserChangeAt = now();
    }
    function onStateChange() {
      if (internalWrites || !pendingUserChange) return;
      const fresh = now() - pendingUserChangeAt <= 1e4;
      pendingUserChange = false;
      pendingUserChangeAt = 0;
      if (fresh) return reconcile({ forceRemote: false });
    }
    function start() {
      var _a;
      if (started) return;
      started = true;
      const unbindEvents = ((_a = favorites.on) == null ? void 0 : _a.call(favorites, "add,remove", onFavoriteEvent)) || (() => {
      });
      const unbindState = typeof favorites.onStateChange === "function" ? favorites.onStateChange(onStateChange) : (() => {
      });
      unsubscribe = () => {
        unbindEvents();
        unbindState();
      };
    }
    function stop() {
      unsubscribe == null ? void 0 : unsubscribe();
      unsubscribe = null;
      started = false;
    }
    return Object.freeze({ id: "likes-sync", syncOrder: 10, start, stop, poll, reconcile, shouldRetry(result) {
      return (result == null ? void 0 : result.state) === "failed" && retryableError(result.error || result);
    }, getState: () => {
      const current = state();
      return {
        started,
        syncing: Boolean(inFlight),
        account_id: account(),
        initialized: Boolean(current.initialized),
        remote_activity: current.remote_activity || null,
        baseline_count: Object.keys(current.baseline || {}).length,
        checked_at: current.checked_at || null
      };
    } });
  }

  // src/ui/settings-presentation.js
  var ACCOUNT_TEXT = {
    en: {
      notConnected: "Connect Simkl to check the account plan.",
      unknown: "The Simkl account plan has not been checked yet.",
      checking: "Checking the Simkl account plan\u2026",
      checkingLast: "Checking\u2026 Last known plan: {plan} \xB7 checked: {date}",
      value: "Plan: {plan} \xB7 checked: {date}",
      stale: "Could not refresh. Last known plan: {plan} \xB7 checked: {date}",
      unavailable: "Could not retrieve the Simkl account status."
    },
    ru: {
      notConnected: "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u0435 Simkl, \u0447\u0442\u043E\u0431\u044B \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u0442\u0430\u0440\u0438\u0444 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430.",
      unknown: "\u0422\u0430\u0440\u0438\u0444 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 Simkl \u0435\u0449\u0451 \u043D\u0435 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D.",
      checking: "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u044E \u0442\u0430\u0440\u0438\u0444 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 Simkl\u2026",
      checkingLast: "\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u044E\u2026 \u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435: {plan} \xB7 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043E: {date}",
      value: "\u0422\u0430\u0440\u0438\u0444: {plan} \xB7 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043E: {date}",
      stale: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C. \u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435: {plan} \xB7 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043E: {date}",
      unavailable: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0441\u0442\u0430\u0442\u0443\u0441 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 Simkl."
    }
  };
  var SETTINGS_COMPONENT_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M7.2 7.1A7 7 0 0 1 19 8.5l1.1 1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M20.1 5.8v3.9h-3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M16.8 16.9A7 7 0 0 1 5 15.5l-1.1-1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M3.9 18.2v-3.9h3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.7 11h6.6M8.7 13.5h4.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  function settingsComponentName(version, baseName = "Lampa Sync") {
    const current = String(version || "").trim();
    return current ? `${baseName} \xB7 ${current}` : baseName;
  }
  function accountStatusDescription({
    accountStatus = null,
    connected = false,
    loading = false,
    error = false,
    language = "en",
    formatDate = (value) => String(value || "")
  } = {}) {
    const text = ACCOUNT_TEXT[language === "ru" ? "ru" : "en"];
    if (!connected) return text.notConnected;
    const plan = String((accountStatus == null ? void 0 : accountStatus.plan) || "").toUpperCase();
    const dateValue = String((accountStatus == null ? void 0 : accountStatus.checked_at) || "");
    const date = dateValue ? String(formatDate(dateValue) || dateValue) : "";
    const validPlan = ["FREE", "PRO", "VIP"].includes(plan);
    const lastKnown = validPlan && date ? { plan, date } : null;
    if (loading) {
      return lastKnown ? text.checkingLast.replace("{plan}", lastKnown.plan).replace("{date}", lastKnown.date) : text.checking;
    }
    if (error) {
      return lastKnown ? text.stale.replace("{plan}", lastKnown.plan).replace("{date}", lastKnown.date) : text.unavailable;
    }
    if (!lastKnown) return text.unknown;
    return text.value.replace("{plan}", lastKnown.plan).replace("{date}", lastKnown.date);
  }
  var RATE_LIMIT_TEXT = {
    en: {
      notConnected: "Connect Simkl to read the API quota.",
      waiting: "Waiting for Simkl rate-limit headers. They may be absent on the first request after authorization or on cached responses.",
      value: "Daily AUTH V2 quota (429 user_limit_exceeded): {used} / {limit} used \xB7 {remaining} left \xB7 updated {time} \xB7 API usage totals are separate \xB7 resets in {reset} (New York)"
    },
    ru: {
      notConnected: "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u0435 Simkl, \u0447\u0442\u043E\u0431\u044B \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0434\u0430\u043D\u043D\u044B\u0435 \u043E \u043A\u0432\u043E\u0442\u0435 API.",
      waiting: "\u041E\u0436\u0438\u0434\u0430\u044E \u0437\u0430\u0433\u043E\u043B\u043E\u0432\u043A\u0438 \u043B\u0438\u043C\u0438\u0442\u0430 Simkl. \u0418\u0445 \u043C\u043E\u0436\u0435\u0442 \u043D\u0435 \u0431\u044B\u0442\u044C \u0432 \u043F\u0435\u0440\u0432\u043E\u043C \u0437\u0430\u043F\u0440\u043E\u0441\u0435 \u043F\u043E\u0441\u043B\u0435 \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u0438 \u0438 \u0432 \u043E\u0442\u0432\u0435\u0442\u0430\u0445 \u0438\u0437 \u043A\u044D\u0448\u0430.",
      value: "\u0414\u043D\u0435\u0432\u043D\u0430\u044F \u043A\u0432\u043E\u0442\u0430 AUTH V2 (429 user_limit_exceeded): {used} / {limit} \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u043D\u043E \xB7 \u043E\u0441\u0442\u0430\u043B\u043E\u0441\u044C {remaining} \xB7 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u043E {time} \xB7 \u043E\u0431\u0449\u0430\u044F \u0441\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0430 API usage \u2014 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0439 \u0441\u0447\u0451\u0442\u0447\u0438\u043A \xB7 \u0441\u0431\u0440\u043E\u0441 \u0447\u0435\u0440\u0435\u0437 {reset} (\u041D\u044C\u044E-\u0419\u043E\u0440\u043A)"
    }
  };
  function rateLimitDescription({
    rateLimitStatus = null,
    connected = false,
    now = Date.now(),
    language = "en",
    formatTime = (value) => new Date(value).toLocaleTimeString()
  } = {}) {
    const text = RATE_LIMIT_TEXT[language === "ru" ? "ru" : "en"];
    if (!connected) return text.notConnected;
    const limit = Number(rateLimitStatus == null ? void 0 : rateLimitStatus.limit);
    const remaining = Number(rateLimitStatus == null ? void 0 : rateLimitStatus.remaining);
    const observedAt = Number(rateLimitStatus == null ? void 0 : rateLimitStatus.observedAt);
    const resetAt = Number(rateLimitStatus == null ? void 0 : rateLimitStatus.resetAt);
    if (!Number.isSafeInteger(limit) || limit <= 0 || !Number.isSafeInteger(remaining) || remaining < 0 || remaining > limit || !Number.isFinite(observedAt) || !Number.isFinite(resetAt) || resetAt <= now) {
      return text.waiting;
    }
    const totalMinutes = Math.max(1, Math.ceil((resetAt - now) / 6e4));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    let reset;
    if (language === "ru") {
      reset = hours > 0 ? `${hours} \u0447 ${minutes} \u043C\u0438\u043D` : `${minutes} \u043C\u0438\u043D`;
    } else {
      reset = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
    }
    const locale = language === "ru" ? "ru-RU" : "en-US";
    const used = limit - remaining;
    const formattedLimit = new Intl.NumberFormat(locale).format(limit);
    const formattedUsed = new Intl.NumberFormat(locale).format(used);
    const formattedRemaining = new Intl.NumberFormat(locale).format(remaining);
    const updatedAt = String(formatTime(observedAt) || "");
    return text.value.replace("{used}", formattedUsed).replace("{limit}", formattedLimit).replace("{remaining}", formattedRemaining).replace("{time}", updatedAt).replace("{reset}", reset);
  }

  // src/ui/device-auth-qr.js
  var import_qrcode_generator = __toESM(require_qrcode(), 1);
  function createDeviceAuthQrSvg(url) {
    const value = String(url || "").trim();
    if (!value) return null;
    try {
      const qr = (0, import_qrcode_generator.default)(0, "Q");
      qr.addData(value, "Byte");
      qr.make();
      return qr.createSvgTag(5, 4);
    } catch {
      return null;
    }
  }

  // src/ui/settings-ui.js
  var TEXT2 = {
    en: {
      component: "Lampa Sync",
      accountPage: "Simkl account",
      playbackPage: "Playback",
      watchlistPage: "Watchlist",
      openAccount: "Simkl account",
      openPlayback: "Playback",
      openWatchlist: "Watchlist",
      clientId: "Simkl Client ID",
      clientIdDesc: "Public Client ID for Simkl AUTH V2.",
      unset: "Not set",
      saveClient: "Set / change Client ID",
      connect: "Connect Simkl",
      reconnect: "Reconnect Simkl",
      connectDesc: "Device Authorization (AUTH V2).",
      remember: "Remember authorization",
      rememberDesc: "Store only the refresh token in Lampa Storage to restore the connection after a restart. WARNING: other Lampa plugins running in the same app may be able to read the refresh token from the shared Lampa Storage. Enable this setting only on a trusted device.",
      disconnect: "Disconnect Simkl",
      account: "Simkl subscription",
      accountMissing: "Not connected",
      notConnected: "Simkl is not connected.",
      accountRefreshSuccess: "Simkl account status updated.",
      refreshAccount: "Refresh account status",
      apiQuota: "Simkl API quota",
      scrobble: "Playback scrobbling",
      scrobbleDesc: "Send playback start, pause and stop to Simkl.",
      autoWatching: "Add new shows to Watching",
      autoWatchingDesc: "When playback starts, add a show to Watching if it is not in the Simkl library.",
      threshold: "Completion threshold",
      thresholdDesc: "Simkl start/stop min_progress threshold.",
      syncNow: "Sync Watch Later now",
      initialSync: "Initial Watch Later synchronization",
      initialSyncDesc: "Compare current Lampa Watch Later with Simkl Plan to Watch. Conflicts are resolved explicitly.",
      connecting: "Requesting a device code\u2026",
      authIntro: "Scan the QR code or open the Simkl page and enter this code. Keep Lampa open until authorization completes.",
      qrLabel: "Simkl authorization QR code",
      authWaiting: "Waiting for authorization\u2026",
      copyCode: "Copy code",
      copyUrl: "Copy link",
      open: "Open Simkl",
      cancel: "Cancel",
      connected: "Simkl connected.",
      disconnected: "Simkl disconnected.",
      connectFailed: "Simkl authorization failed: ",
      copied: "Copied.",
      copyFailed: "Could not copy.",
      accountRefreshFailed: "Could not refresh Simkl account: ",
      syncComplete: "Watchlist synchronization completed.",
      syncFailed: "Watchlist synchronization failed: ",
      syncConflict: "This Lampa item has a different Simkl status.",
      useLampa: "Use Lampa \u2014 set Simkl to Plan to Watch",
      useSimkl: "Use Simkl \u2014 remove from Lampa Watch Later",
      unresolved: "Some items could not be identified unambiguously.",
      conflicts: "Unresolved conflicts: ",
      imported: "Imported from Simkl: ",
      uploaded: "Uploaded to Simkl: ",
      expired: "The device code expired. Start again.",
      denied: "Authorization was denied.",
      authCancelled: "Authorization cancelled."
    },
    ru: {
      component: "Lampa Sync",
      accountPage: "\u0410\u043A\u043A\u0430\u0443\u043D\u0442 Simkl",
      playbackPage: "\u0412\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u0435",
      watchlistPage: "\u0421\u043F\u0438\u0441\u043E\u043A \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430",
      openAccount: "\u0410\u043A\u043A\u0430\u0443\u043D\u0442 Simkl",
      openPlayback: "\u0412\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u0435",
      openWatchlist: "\u0421\u043F\u0438\u0441\u043E\u043A \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430",
      clientId: "Simkl Client ID",
      clientIdDesc: "\u041F\u0443\u0431\u043B\u0438\u0447\u043D\u044B\u0439 Client ID \u0434\u043B\u044F Simkl AUTH V2.",
      unset: "\u041D\u0435 \u0437\u0430\u0434\u0430\u043D",
      saveClient: "\u0423\u043A\u0430\u0437\u0430\u0442\u044C / \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C Client ID",
      connect: "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u044C Simkl",
      reconnect: "\u041F\u0435\u0440\u0435\u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u044C Simkl",
      connectDesc: "Device Authorization (AUTH V2).",
      remember: "\u0417\u0430\u043F\u043E\u043C\u0438\u043D\u0430\u0442\u044C \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u044E",
      rememberDesc: "\u0421\u043E\u0445\u0440\u0430\u043D\u044F\u0442\u044C \u0442\u043E\u043B\u044C\u043A\u043E refresh token \u0432 Lampa Storage, \u0447\u0442\u043E\u0431\u044B \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u0430\u0432\u043B\u0438\u0432\u0430\u0442\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u043F\u043E\u0441\u043B\u0435 \u043F\u0435\u0440\u0435\u0437\u0430\u043F\u0443\u0441\u043A\u0430. \u0412\u041D\u0418\u041C\u0410\u041D\u0418\u0415: \u0434\u0440\u0443\u0433\u0438\u0435 \u043F\u043B\u0430\u0433\u0438\u043D\u044B Lampa, \u0440\u0430\u0431\u043E\u0442\u0430\u044E\u0449\u0438\u0435 \u0432 \u0442\u043E\u043C \u0436\u0435 \u043F\u0440\u0438\u043B\u043E\u0436\u0435\u043D\u0438\u0438, \u043F\u043E\u0442\u0435\u043D\u0446\u0438\u0430\u043B\u044C\u043D\u043E \u043C\u043E\u0433\u0443\u0442 \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C refresh token \u0438\u0437 \u043E\u0431\u0449\u0435\u0433\u043E Lampa Storage. \u0412\u043A\u043B\u044E\u0447\u0430\u0439\u0442\u0435 \u044D\u0442\u0443 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0443 \u0442\u043E\u043B\u044C\u043A\u043E \u043D\u0430 \u0434\u043E\u0432\u0435\u0440\u0435\u043D\u043D\u043E\u043C \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0435.",
      disconnect: "\u041E\u0442\u043A\u043B\u044E\u0447\u0438\u0442\u044C Simkl",
      account: "\u041F\u043E\u0434\u043F\u0438\u0441\u043A\u0430 Simkl",
      accountMissing: "\u041D\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D",
      notConnected: "Simkl \u043D\u0435 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D.",
      accountRefreshSuccess: "\u0421\u0442\u0430\u0442\u0443\u0441 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430 Simkl \u043E\u0431\u043D\u043E\u0432\u043B\u0451\u043D.",
      refreshAccount: "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0441\u0442\u0430\u0442\u0443\u0441 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430",
      apiQuota: "\u041A\u0432\u043E\u0442\u0430 Simkl API",
      scrobble: "\u041E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u0442\u044C \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u0432 Simkl",
      scrobbleDesc: "\u041F\u0435\u0440\u0435\u0434\u0430\u0432\u0430\u0442\u044C \u043D\u0430\u0447\u0430\u043B\u043E, \u043F\u0430\u0443\u0437\u0443 \u0438 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u0435 \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u044F.",
      autoWatching: "\u0414\u043E\u0431\u0430\u0432\u043B\u044F\u0442\u044C \u043D\u043E\u0432\u044B\u0435 \u0441\u0435\u0440\u0438\u0430\u043B\u044B \u0432 Watching",
      autoWatchingDesc: "\u041F\u0440\u0438 \u043D\u0430\u0447\u0430\u043B\u0435 \u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u0442\u044C \u0441\u0435\u0440\u0438\u0430\u043B \u0432 Watching, \u0435\u0441\u043B\u0438 \u0435\u0433\u043E \u0435\u0449\u0451 \u043D\u0435\u0442 \u0432 \u0431\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0435 Simkl.",
      threshold: "\u041F\u043E\u0440\u043E\u0433 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u044F",
      thresholdDesc: "\u041F\u043E\u0440\u043E\u0433 min_progress \u0434\u043B\u044F start/stop \u0437\u0430\u043F\u0440\u043E\u0441\u043E\u0432 Simkl.",
      syncNow: "\u0421\u0438\u043D\u0445\u0440\u043E\u043D\u0438\u0437\u0438\u0440\u043E\u0432\u0430\u0442\u044C Watch Later",
      initialSync: "\u041F\u0435\u0440\u0432\u0438\u0447\u043D\u0430\u044F \u0441\u0438\u043D\u0445\u0440\u043E\u043D\u0438\u0437\u0430\u0446\u0438\u044F Watch Later",
      initialSyncDesc: "\u0421\u0440\u0430\u0432\u043D\u0438\u0442\u044C Lampa Watch Later \u0441 Simkl Plan to Watch. \u041A\u043E\u043D\u0444\u043B\u0438\u043A\u0442\u044B \u0440\u0430\u0437\u0440\u0435\u0448\u0430\u044E\u0442\u0441\u044F \u044F\u0432\u043D\u043E.",
      connecting: "\u0417\u0430\u043F\u0440\u0430\u0448\u0438\u0432\u0430\u044E \u043A\u043E\u0434 \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u0438\u2026",
      authIntro: "\u041E\u0442\u0441\u043A\u0430\u043D\u0438\u0440\u0443\u0439 QR-\u043A\u043E\u0434 \u0438\u043B\u0438 \u043E\u0442\u043A\u0440\u043E\u0439 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443 Simkl \u0438 \u0432\u0432\u0435\u0434\u0438 \u044D\u0442\u043E\u0442 \u043A\u043E\u0434. \u041D\u0435 \u0437\u0430\u043A\u0440\u044B\u0432\u0430\u0439 Lampa \u0434\u043E \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u044F \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u0438.",
      qrLabel: "QR-\u043A\u043E\u0434 \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u0438 Simkl",
      authWaiting: "\u041E\u0436\u0438\u0434\u0430\u043D\u0438\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F\u2026",
      copyCode: "\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043A\u043E\u0434",
      copyUrl: "\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443",
      open: "\u041E\u0442\u043A\u0440\u044B\u0442\u044C Simkl",
      cancel: "\u041E\u0442\u043C\u0435\u043D\u0430",
      connected: "Simkl \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0451\u043D.",
      disconnected: "Simkl \u043E\u0442\u043A\u043B\u044E\u0447\u0451\u043D.",
      connectFailed: "\u041E\u0448\u0438\u0431\u043A\u0430 \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u0438 Simkl: ",
      copied: "\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u043E.",
      copyFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C.",
      accountRefreshFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0430\u043A\u043A\u0430\u0443\u043D\u0442 Simkl: ",
      syncComplete: "\u0421\u0438\u043D\u0445\u0440\u043E\u043D\u0438\u0437\u0430\u0446\u0438\u044F \u0441\u043F\u0438\u0441\u043A\u043E\u0432 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0430.",
      syncFailed: "\u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u0438\u043D\u0445\u0440\u043E\u043D\u0438\u0437\u0430\u0446\u0438\u0438 Watchlist: ",
      syncConflict: "\u0423 \u044D\u0442\u043E\u0439 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438 \u0432 Simkl \u0443\u0436\u0435 \u0434\u0440\u0443\u0433\u043E\u0439 \u0441\u0442\u0430\u0442\u0443\u0441.",
      useLampa: "\u0418\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u044C Lampa \u2014 \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C Plan to Watch \u0432 Simkl",
      useSimkl: "\u0418\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u044C Simkl \u2014 \u0443\u0431\u0440\u0430\u0442\u044C \u0438\u0437 Lampa Watch Later",
      unresolved: "\u041D\u0435\u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0438 \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0434\u043D\u043E\u0437\u043D\u0430\u0447\u043D\u043E \u0441\u043E\u043F\u043E\u0441\u0442\u0430\u0432\u0438\u0442\u044C.",
      conflicts: "\u041D\u0435\u0440\u0430\u0437\u0440\u0435\u0448\u0451\u043D\u043D\u044B\u0435 \u043A\u043E\u043D\u0444\u043B\u0438\u043A\u0442\u044B: ",
      imported: "\u0418\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0438\u0437 Simkl: ",
      uploaded: "\u041E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E \u0432 Simkl: ",
      expired: "\u0421\u0440\u043E\u043A \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u043A\u043E\u0434\u0430 \u0438\u0441\u0442\u0451\u043A. \u041D\u0430\u0447\u043D\u0438 \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u0437\u0430\u043D\u043E\u0432\u043E.",
      denied: "\u0410\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u044F \u043E\u0442\u043A\u043B\u043E\u043D\u0435\u043D\u0430.",
      authCancelled: "\u0410\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u044F \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u0430."
    }
  };
  var COMPONENT = "lampa_sync_settings";
  var ACCOUNT_COMPONENT = "lampa_sync_settings_account";
  var PLAYBACK_COMPONENT = "lampa_sync_settings_playback";
  var WATCHLIST_COMPONENT = "lampa_sync_settings_watchlist";
  var KEYS = {
    remember: "lampa_sync_remember_auth",
    scrobble: "lampa_sync_scrobble_enabled",
    autoWatching: "lampa_sync_auto_add_show_watching",
    threshold: "lampa_sync_scrobble_completion_percent"
  };
  function createSettingsUI({ Lampa, root = typeof window !== "undefined" ? window : null, storage, getRuntime, logger = null } = {}) {
    if (!storage || typeof getRuntime !== "function") {
      return Object.freeze({ id: "settings-ui", start() {
        return false;
      }, stop() {
      }, available: false });
    }
    const $ = root.jQuery || root.$;
    let started = false;
    let clientIdValue = null;
    let accountItem = null;
    let connectItem = null;
    let rateLimitItem = null;
    let rateLimitTimer = null;
    let accountStatusLoading = false;
    let accountStatusError = false;
    let authModalOpen = false;
    let activeModalContent = null;
    let authSession = null;
    let activeModalSession = null;
    let activeModalController = null;
    function t(key2) {
      var _a, _b;
      let language = "en";
      try {
        language = String(((_b = (_a = Lampa.Storage) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a, "language", "en")) || "en").toLowerCase().split(/[-_]/)[0];
      } catch {
      }
      return TEXT2[language === "ru" ? "ru" : "en"][key2] || TEXT2.en[key2] || key2;
    }
    function notify(message) {
      var _a, _b, _c, _d;
      try {
        if (typeof ((_a = Lampa.Noty) == null ? void 0 : _a.show) === "function") Lampa.Noty.show(message);
        else if (typeof ((_b = Lampa.Notice) == null ? void 0 : _b.show) === "function") Lampa.Notice.show(message);
        else (_d = (_c = root.console) == null ? void 0 : _c.info) == null ? void 0 : _d.call(_c, "[Lampa Sync]", message);
      } catch {
      }
    }
    function log(level, event, details = {}) {
      var _a;
      (_a = logger == null ? void 0 : logger[level]) == null ? void 0 : _a.call(logger, "settings." + event, details);
    }
    function formatCheckedAt(value) {
      var _a, _b;
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) return String(value || "");
      try {
        const parsed = (_b = (_a = Lampa.Utils) == null ? void 0 : _a.parseTime) == null ? void 0 : _b.call(_a, date.getTime());
        if (parsed == null ? void 0 : parsed.briefly) return parsed.briefly;
      } catch {
      }
      return date.toLocaleString();
    }
    function accountDescription() {
      var _a, _b, _c;
      const state = (_a = getRuntime()) == null ? void 0 : _a.getState();
      return accountStatusDescription({
        accountStatus: state == null ? void 0 : state.accountStatus,
        connected: Boolean(state == null ? void 0 : state.connected),
        loading: accountStatusLoading,
        error: accountStatusError,
        language: String(((_c = (_b = Lampa.Storage) == null ? void 0 : _b.get) == null ? void 0 : _c.call(_b, "language", "en")) || "en").toLowerCase().split(/[-_]/)[0],
        formatDate: formatCheckedAt
      });
    }
    function setClientIdDisplay(value) {
      var _a, _b;
      const displayValue = String(value || t("unset"));
      (_a = clientIdValue == null ? void 0 : clientIdValue.text) == null ? void 0 : _a.call(clientIdValue, displayValue);
      (_b = clientIdValue == null ? void 0 : clientIdValue.attr) == null ? void 0 : _b.call(clientIdValue, "title", value ? displayValue : "");
    }
    function renderClientId(item) {
      var _a, _b, _c;
      if (!$ || !(item == null ? void 0 : item.append)) return;
      clientIdValue = $('<div class="settings-param__value"></div>');
      (_a = clientIdValue.css) == null ? void 0 : _a.call(clientIdValue, {
        "max-width": "48%",
        "min-width": "0",
        "overflow": "hidden",
        "text-overflow": "ellipsis",
        "white-space": "nowrap"
      });
      setClientIdDisplay((_c = (_b = getRuntime()) == null ? void 0 : _b.getSettings()) == null ? void 0 : _c.clientId);
      item.append(clientIdValue);
    }
    function updateClientId() {
      var _a, _b;
      setClientIdDisplay((_b = (_a = getRuntime()) == null ? void 0 : _a.getSettings()) == null ? void 0 : _b.clientId);
    }
    function renderAccount(item) {
      var _a;
      if (!$ || !(item == null ? void 0 : item.find)) return;
      accountItem = item;
      (_a = item.removeClass) == null ? void 0 : _a.call(item, "selector");
      item.find(".settings-param__descr").text(accountDescription());
    }
    function connectLabelKey() {
      var _a, _b;
      return ((_b = (_a = getRuntime()) == null ? void 0 : _a.getState()) == null ? void 0 : _b.connected) ? "reconnect" : "connect";
    }
    function renderConnect(item) {
      if (!(item == null ? void 0 : item.find)) return;
      connectItem = item;
      updateConnect();
    }
    function updateConnect() {
      var _a, _b, _c;
      (_c = (_b = (_a = connectItem == null ? void 0 : connectItem.find) == null ? void 0 : _a.call(connectItem, ".settings-param__name")) == null ? void 0 : _b.text) == null ? void 0 : _c.call(_b, t(connectLabelKey()));
    }
    function updateAccount() {
      if (accountItem == null ? void 0 : accountItem.length) accountItem.find(".settings-param__descr").text(accountDescription());
      updateConnect();
    }
    function formatRateLimitTime(value) {
      var _a, _b, _c, _d;
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) return "";
      try {
        const parsed = (_b = (_a = Lampa.Utils) == null ? void 0 : _a.parseTime) == null ? void 0 : _b.call(_a, date.getTime());
        if (parsed == null ? void 0 : parsed.briefly) return parsed.briefly;
      } catch {
      }
      const language = String(((_d = (_c = Lampa.Storage) == null ? void 0 : _c.get) == null ? void 0 : _d.call(_c, "language", "en")) || "en").toLowerCase().split(/[-_]/)[0];
      return date.toLocaleTimeString(language === "ru" ? "ru-RU" : "en-US", {
        hour: "2-digit",
        minute: "2-digit"
      });
    }
    function rateLimitDescriptionText() {
      var _a, _b, _c;
      const state = (_a = getRuntime()) == null ? void 0 : _a.getState();
      const language = String(((_c = (_b = Lampa.Storage) == null ? void 0 : _b.get) == null ? void 0 : _c.call(_b, "language", "en")) || "en").toLowerCase().split(/[-_]/)[0];
      return rateLimitDescription({
        rateLimitStatus: state == null ? void 0 : state.rateLimitStatus,
        connected: Boolean(state == null ? void 0 : state.connected),
        language,
        now: Date.now(),
        formatTime: formatRateLimitTime
      });
    }
    function renderRateLimit(item) {
      var _a;
      if (!$ || !(item == null ? void 0 : item.find)) return;
      rateLimitItem = item;
      (_a = item.removeClass) == null ? void 0 : _a.call(item, "selector");
      item.find(".settings-param__descr").text(rateLimitDescriptionText());
    }
    function updateRateLimit() {
      if (rateLimitItem == null ? void 0 : rateLimitItem.length) {
        rateLimitItem.find(".settings-param__descr").text(rateLimitDescriptionText());
      }
    }
    function editClientId() {
      var _a, _b, _c;
      if (!((_a = Lampa.Input) == null ? void 0 : _a.edit)) {
        notify(t("copyFailed"));
        return;
      }
      Lampa.Input.edit({
        title: t("clientId"),
        value: ((_c = (_b = getRuntime()) == null ? void 0 : _b.getSettings()) == null ? void 0 : _c.clientId) || "",
        free: true,
        nosave: true,
        nomic: true,
        confirmOnly: true
      }, (value) => {
        try {
          getRuntime().setClientId(String(value || "").trim());
          updateClientId();
          updateAccount();
        } catch (error) {
          notify(String((error == null ? void 0 : error.message) || error));
        }
      });
    }
    async function copyValue(value) {
      var _a;
      try {
        if ((_a = Lampa.Utils) == null ? void 0 : _a.copyTextToClipboard) {
          Lampa.Utils.copyTextToClipboard(value, () => notify(t("copied")), () => notify(t("copyFailed")));
          return;
        }
        await root.navigator.clipboard.writeText(value);
        notify(t("copied"));
      } catch {
        notify(t("copyFailed"));
      }
    }
    function captureActiveController() {
      var _a, _b;
      try {
        const active = (_b = (_a = Lampa.Controller) == null ? void 0 : _a.enabled) == null ? void 0 : _b.call(_a);
        const name = typeof active === "string" ? active : active == null ? void 0 : active.name;
        return typeof name === "string" && name ? name : null;
      } catch {
        return null;
      }
    }
    function closeAuthModal(session) {
      var _a, _b, _c;
      if (!session || session !== activeModalSession) return;
      authModalOpen = false;
      activeModalContent = null;
      try {
        (_b = (_a = Lampa.Modal) == null ? void 0 : _a.close) == null ? void 0 : _b.call(_a);
      } catch {
      }
      const controller = activeModalController;
      activeModalSession = null;
      activeModalController = null;
      if (controller && typeof ((_c = Lampa.Controller) == null ? void 0 : _c.toggle) === "function") {
        try {
          Lampa.Controller.toggle(controller);
        } catch {
        }
      }
    }
    function cancelAuthorization(session = authSession) {
      var _a, _b;
      if (!session || authSession !== session || session.cancelled || session.finished || !authModalOpen || activeModalSession !== session) return;
      session.cancelled = true;
      authSession = null;
      (_b = (_a = getRuntime()) == null ? void 0 : _a.cancelDeviceAuthorization) == null ? void 0 : _b.call(_a);
      closeAuthModal(session);
      notify(t("authCancelled"));
    }
    function showDeviceCode(device, session) {
      var _a;
      if (!((_a = Lampa.Modal) == null ? void 0 : _a.open) || !$) throw new Error("Lampa Modal is unavailable");
      if (authSession !== session || session.cancelled) return false;
      const url = String(device.verification_uri_complete || device.verification_uri || "https://simkl.com/pin");
      const content = $('<div style="text-align:center;padding:.2em .15em;max-height:68vh;overflow-y:auto"></div>');
      content.append($('<div style="line-height:1.3;margin-bottom:.35em"></div>').text(t("authIntro")));
      const qrSvg = createDeviceAuthQrSvg(url);
      if (qrSvg) {
        try {
          const qrFrame = $('<div style="display:flex;justify-content:center;margin:.25em auto .45em;padding:.35em;background:#fff;border-radius:.35em;width:fit-content;max-width:100%"></div>');
          const qrImage = $(qrSvg).attr("role", "img").attr("aria-label", t("qrLabel")).css({ display: "block", width: "min(144px, 22vh, 36vw)", height: "auto", "max-width": "100%" });
          qrFrame.append(qrImage);
          content.append(qrFrame);
        } catch (error) {
          log("warn", "device_qr_render_failed", { message: String((error == null ? void 0 : error.message) || error).slice(0, 120) });
        }
      } else {
        log("warn", "device_qr_generation_failed");
      }
      content.append($('<div style="font-size:.82em;line-height:1.25;overflow-wrap:anywhere;margin:.2em 0 .45em"></div>').text(url));
      content.append($('<div style="font-size:.8em;opacity:.75;margin-bottom:.15em"></div>').text("Code"));
      content.append($('<div style="font-size:1.5em;font-weight:bold;letter-spacing:.14em;line-height:1.25;padding:.2em .35em;background:rgba(128,128,128,.18);border-radius:.35em;user-select:text"></div>').text(device.user_code));
      content.append($('<div style="font-size:.82em;opacity:.7;line-height:1.3;margin-top:.45em"></div>').text(t("authWaiting")));
      activeModalSession = session;
      activeModalController = captureActiveController();
      activeModalContent = content;
      authModalOpen = true;
      Lampa.Modal.open({
        title: t(connectLabelKey()),
        html: content,
        size: "medium",
        mask: true,
        buttons: [
          { name: t("copyCode"), onSelect: () => copyValue(String(device.user_code)) },
          { name: t("copyUrl"), onSelect: () => copyValue(url) },
          { name: t("open"), onSelect: () => {
            try {
              root.open(url, "_blank");
            } catch {
              notify(t("copyFailed"));
            }
          } },
          { name: t("cancel"), onSelect: () => cancelAuthorization(session) }
        ],
        onBack: () => cancelAuthorization(session)
      });
      return true;
    }
    async function connect() {
      const runtime = getRuntime();
      if (!runtime || authSession) return;
      const session = { cancelled: false, finished: false };
      authSession = session;
      notify(t("connecting"));
      try {
        const device = await runtime.requestDeviceCode();
        if (!(device == null ? void 0 : device.device_code) || !(device == null ? void 0 : device.user_code)) throw new Error("Simkl did not return a valid device code");
        if (authSession !== session || session.cancelled) return;
        showDeviceCode(device, session);
        await runtime.pollDeviceAuthorization(device, {
          isCancelled: () => session.cancelled || authSession !== session,
          onPending: ({ slowDown }) => {
            if (slowDown && authSession === session && activeModalContent) {
              activeModalContent.find("div").last().text(t("authWaiting"));
            }
          }
        });
        if (session.cancelled || authSession !== session) return;
        session.finished = true;
        authSession = null;
        closeAuthModal(session);
        try {
          await runtime.refreshAccountStatus();
        } catch (accountError) {
          notify(t("accountRefreshFailed") + String((accountError == null ? void 0 : accountError.message) || accountError).slice(0, 180));
        }
        updateAccount();
        notify(t("connected"));
        await runtime.retryWatchlistSync();
      } catch (error) {
        if (session.cancelled || authSession !== session) return;
        authSession = null;
        closeAuthModal(session);
        if ((error == null ? void 0 : error.code) === "AUTH_CANCELLED") return;
        if ((error == null ? void 0 : error.code) === "EXPIRED_TOKEN") notify(t("expired"));
        else if ((error == null ? void 0 : error.apiCode) === "access_denied") notify(t("denied"));
        else notify(t("connectFailed") + String((error == null ? void 0 : error.message) || error).slice(0, 180));
        log("warn", "connect_failed", {
          status: Number(error == null ? void 0 : error.status) || 0,
          code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""),
          message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
        });
      }
    }
    async function refreshAccount() {
      var _a;
      try {
        const runtime = getRuntime();
        if (!((_a = runtime.getState()) == null ? void 0 : _a.connected)) {
          notify(t("notConnected"));
          return;
        }
        const status = await runtime.refreshAccountStatus();
        if (!status) {
          notify(t("notConnected"));
          return;
        }
        notify(t("accountRefreshSuccess"));
      } catch (error) {
        notify(t("accountRefreshFailed") + String((error == null ? void 0 : error.message) || error).slice(0, 180));
      } finally {
        updateAccount();
      }
    }
    function setAccountStatusState(state = {}) {
      accountStatusLoading = state.loading === true;
      accountStatusError = state.error === true;
      updateAccount();
    }
    async function manualSync() {
      try {
        const result = await getRuntime().retryWatchlistSync();
        if (result.state === "complete") {
          notify(t("syncComplete") + " " + t("imported") + result.imported + ".");
        } else notify(t("syncFailed") + String(result.message || result.state));
      } catch (error) {
        notify(t("syncFailed") + String((error == null ? void 0 : error.message) || error).slice(0, 180));
      }
    }
    function resolveConflicts(result, decisions = {}) {
      var _a, _b, _c;
      if (!result || result.state !== "incomplete") return Promise.resolve(result);
      if ((_a = result.conflicts) == null ? void 0 : _a.length) {
        const conflict = result.conflicts[0];
        const title = conflict.title || ((_b = conflict.card) == null ? void 0 : _b.title) || ((_c = conflict.card) == null ? void 0 : _c.name) || t("syncConflict");
        return new Promise((resolve) => {
          Lampa.Select.show({
            title: t("syncConflict") + "\n" + title,
            items: [
              { title: t("useLampa"), onSelect: async () => {
                decisions[conflict.key] = "lampa";
                const next = await getRuntime().runInitialWatchLaterSync({ decisions });
                resolve(resolveConflicts(next, decisions));
              } },
              { title: t("useSimkl"), onSelect: async () => {
                decisions[conflict.key] = "simkl";
                const next = await getRuntime().runInitialWatchLaterSync({ decisions });
                resolve(resolveConflicts(next, decisions));
              } }
            ]
          });
        });
      }
      return Promise.resolve(result);
    }
    async function initialSync() {
      var _a, _b, _c;
      try {
        let result = await getRuntime().runInitialWatchLaterSync();
        result = await resolveConflicts(result);
        if ((result == null ? void 0 : result.state) === "complete") notify(t("syncComplete") + " " + t("uploaded") + result.uploaded + ".");
        else {
          const count = ((_a = result == null ? void 0 : result.conflicts) == null ? void 0 : _a.length) || ((_b = result == null ? void 0 : result.unresolved) == null ? void 0 : _b.length) || ((_c = result == null ? void 0 : result.failures) == null ? void 0 : _c.length) || 0;
          notify(t("unresolved") + " " + t("conflicts") + count);
        }
      } catch (error) {
        notify(t("syncFailed") + String((error == null ? void 0 : error.message) || error).slice(0, 180));
      }
    }
    function addParam(name, type, title, description, onChange = null, extra = {}) {
      const { component = COMPONENT, ...paramExtra } = extra;
      Lampa.SettingsApi.addParam({
        component,
        param: { name, type, ...paramExtra },
        field: { name: title, description: description || "" },
        ...onChange ? { onChange } : {}
      });
    }
    function openSettings(component) {
      var _a, _b;
      try {
        (_b = (_a = Lampa.Settings) == null ? void 0 : _a.create) == null ? void 0 : _b.call(_a, component, {
          onBack: () => {
            var _a2, _b2;
            return (_b2 = (_a2 = Lampa.Settings) == null ? void 0 : _a2.create) == null ? void 0 : _b2.call(_a2, COMPONENT);
          }
        });
      } catch (error) {
        log("warn", "navigation_failed", { component, message: String((error == null ? void 0 : error.message) || error).slice(0, 180) });
      }
    }
    function addNavigationParam(name, title, component) {
      addParam(name, "button", title, "", () => openSettings(component));
    }
    function start() {
      var _a, _b, _c, _d, _e, _f;
      if (started) return true;
      const settings = Lampa == null ? void 0 : Lampa.SettingsApi;
      if (!settings || typeof settings.addComponent !== "function" || typeof settings.addParam !== "function") {
        log("warn", "unavailable", { reason: "Lampa SettingsApi.addComponent/addParam unavailable" });
        try {
          (_b = (_a = Lampa == null ? void 0 : Lampa.Noty) == null ? void 0 : _a.show) == null ? void 0 : _b.call(_a, "Lampa Sync: Settings API is unavailable in this Lampa build.");
        } catch {
        }
        return false;
      }
      started = true;
      try {
        for (const component of [COMPONENT, ACCOUNT_COMPONENT, PLAYBACK_COMPONENT, WATCHLIST_COMPONENT]) {
          (_c = settings.removeComponent) == null ? void 0 : _c.call(settings, component);
        }
        settings.addComponent({
          component: COMPONENT,
          name: settingsComponentName((_d = getRuntime()) == null ? void 0 : _d.version, t("component")),
          icon: SETTINGS_COMPONENT_ICON
        });
        for (const component of [ACCOUNT_COMPONENT, PLAYBACK_COMPONENT, WATCHLIST_COMPONENT]) {
          (_f = (_e = Lampa.Template) == null ? void 0 : _e.add) == null ? void 0 : _f.call(_e, "settings_" + component, "<div></div>");
        }
        addNavigationParam("lampa_sync_open_account", t("openAccount"), ACCOUNT_COMPONENT);
        addNavigationParam("lampa_sync_open_playback", t("openPlayback"), PLAYBACK_COMPONENT);
        addNavigationParam("lampa_sync_open_watchlist", t("openWatchlist"), WATCHLIST_COMPONENT);
        settings.addParam({
          component: ACCOUNT_COMPONENT,
          param: { name: "lampa_sync_client_id", type: "button" },
          field: { name: t("clientId"), description: t("clientIdDesc") },
          onRender: renderClientId,
          onChange: editClientId
        });
        settings.addParam({
          component: ACCOUNT_COMPONENT,
          param: { name: "lampa_sync_connect", type: "button" },
          field: { name: t(connectLabelKey()), description: t("connectDesc") },
          onRender: renderConnect,
          onChange: connect
        });
        settings.addParam({
          component: ACCOUNT_COMPONENT,
          param: { name: "lampa_sync_account_status", type: "static", default: false },
          field: { name: t("account"), description: " " },
          onRender: renderAccount
        });
        settings.addParam({
          component: ACCOUNT_COMPONENT,
          param: { name: "lampa_sync_api_quota", type: "static", default: false },
          field: { name: t("apiQuota"), description: " " },
          onRender: renderRateLimit
        });
        addParam("lampa_sync_refresh_account", "button", t("refreshAccount"), "", refreshAccount, { component: ACCOUNT_COMPONENT });
        addParam(KEYS.remember, "trigger", t("remember"), t("rememberDesc"), (value) => {
          const enabled = value === true || value === "true";
          getRuntime().setRememberAuthorization(enabled);
        }, { default: false, component: ACCOUNT_COMPONENT });
        addParam("lampa_sync_disconnect", "button", t("disconnect"), "", () => {
          getRuntime().disconnect();
          setAccountStatusState({ loading: false, error: false });
          updateAccount();
          notify(t("disconnected"));
        }, { component: ACCOUNT_COMPONENT });
        addParam(KEYS.scrobble, "trigger", t("scrobble"), t("scrobbleDesc"), (value) => {
          const enabled = value === true || value === "true";
          if (enabled && !getRuntime().getState().connected) {
            storage.set(KEYS.scrobble, false);
            notify(t("connect"));
            return;
          }
          storage.set(KEYS.scrobble, enabled);
        }, { default: false, component: PLAYBACK_COMPONENT });
        addParam(KEYS.autoWatching, "trigger", t("autoWatching"), t("autoWatchingDesc"), (value) => {
          storage.set(KEYS.autoWatching, value === true || value === "true");
        }, { default: true, component: PLAYBACK_COMPONENT });
        addParam(KEYS.threshold, "select", t("threshold"), t("thresholdDesc"), null, {
          values: { 50: "50%", 60: "60%", 70: "70%", 80: "80%", 85: "85%", 90: "90%", 95: "95%", 100: "100%" },
          default: 80,
          component: PLAYBACK_COMPONENT
        });
        addParam("lampa_sync_watchlist_now", "button", t("syncNow"), "", manualSync, { component: WATCHLIST_COMPONENT });
        addParam("lampa_sync_initial_watchlater", "button", t("initialSync"), t("initialSyncDesc"), initialSync, { component: WATCHLIST_COMPONENT });
        if (typeof (root == null ? void 0 : root.setInterval) === "function") {
          rateLimitTimer = root.setInterval(updateRateLimit, 6e4);
        }
      } catch (error) {
        started = false;
        log("error", "registration_failed", { message: String((error == null ? void 0 : error.message) || error).slice(0, 180) });
        throw error;
      }
    }
    function stop() {
      var _a, _b;
      if (!started) return;
      if (authModalOpen) cancelAuthorization();
      try {
        (_b = (_a = Lampa.SettingsApi).removeComponent) == null ? void 0 : _b.call(_a, COMPONENT);
      } catch {
      }
      accountItem = null;
      connectItem = null;
      rateLimitItem = null;
      if (rateLimitTimer !== null && typeof (root == null ? void 0 : root.clearInterval) === "function") {
        root.clearInterval(rateLimitTimer);
      }
      rateLimitTimer = null;
      started = false;
    }
    return Object.freeze({ id: "settings-ui", start, stop, updateAccount, updateRateLimit, setAccountStatusState, available: true });
  }

  // src/sync/sync-engine.js
  var RETRY_DELAYS_MS = [15e3, 3e4, 6e4, 12e4, 24e4];
  var ACTIVE_LIST_REFRESH_MS = 15 * 60 * 1e3;
  function isSupportedListActivity(activity) {
    return String((activity == null ? void 0 : activity.component) || "").toLowerCase() === "favorite";
  }
  function normalizeFailure(error) {
    return { state: "failed", status: Number(error == null ? void 0 : error.status) || 0, code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""), message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180), error };
  }
  function createSyncEngine({ provider, modules = [], activity = null, playback = null, root = typeof window !== "undefined" ? window : null, logger = null, now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout, startupDelayMs = 5e3, activeListRefreshMs = ACTIVE_LIST_REFRESH_MS } = {}) {
    const activeProvider = assertProvider(provider);
    const registered = /* @__PURE__ */ new Map();
    const startedModules = [];
    const participants = [];
    let started = false, transition = null, startupTimer = null, activeListTimer = null, retryTimer = null, playbackResumeTimer = null;
    let visibilityHandler = null, unsubscribeActivity = null, unsubscribePlayback = null, playbackActive = false;
    let lastCycleAt = 0, cyclePromise = null, cycleOptions = null, trailing = null;
    const retryState = /* @__PURE__ */ new Map();
    for (const module of modules) {
      if (!module || typeof module.id !== "string" || typeof module.start !== "function") throw new TypeError("Every feature module must expose id and start()");
      if (registered.has(module.id)) throw new Error("Duplicate feature module: " + module.id);
      registered.set(module.id, module);
      if (typeof module.poll === "function") {
        const participantId2 = module.syncParticipantId || module.id;
        if (participants.some((participant) => (participant.syncParticipantId || participant.id) === participantId2)) {
          throw new Error("Duplicate sync participant: " + participantId2);
        }
        participants.push(module);
      }
    }
    participants.sort((left, right) => (Number(left.syncOrder) || 0) - (Number(right.syncOrder) || 0));
    function log(level, event, details = {}) {
      var _a;
      (_a = logger == null ? void 0 : logger[level]) == null ? void 0 : _a.call(logger, "sync_engine." + event, details);
    }
    function isVisible() {
      var _a;
      return !((_a = root == null ? void 0 : root.document) == null ? void 0 : _a.hidden);
    }
    function currentActivity() {
      return typeof (activity == null ? void 0 : activity.current) === "function" ? activity.current() : (activity == null ? void 0 : activity.current) || null;
    }
    function participantId(participant) {
      return (participant == null ? void 0 : participant.syncParticipantId) || (participant == null ? void 0 : participant.id);
    }
    function mergeOptions(left, right) {
      if (left == null && right == null) return null;
      if (left == null) return {
        forceFull: right.forceFull === true,
        refreshActivities: right.refreshActivities === true,
        targets: new Set(right.targets || [])
      };
      if (right == null) return {
        forceFull: left.forceFull === true,
        refreshActivities: left.refreshActivities === true,
        targets: new Set(left.targets || [])
      };
      const leftTargets = new Set(left.targets || []);
      const rightTargets = new Set(right.targets || []);
      const targets = !leftTargets.size || !rightTargets.size ? /* @__PURE__ */ new Set() : /* @__PURE__ */ new Set([...leftTargets, ...rightTargets]);
      return {
        forceFull: left.forceFull === true || right.forceFull === true,
        refreshActivities: left.refreshActivities === true || right.refreshActivities === true,
        targets
      };
    }
    function mergePending(cycle, pending, incoming) {
      return (cycle == null ? void 0 : cycle.targets.size) === 0 ? mergeOptions(mergeOptions(cycle, pending), incoming) : mergeOptions(pending, incoming);
    }
    function normalizeRequest(options = {}) {
      if (typeof options === "string" || Array.isArray(options) || options instanceof Set) options = { targets: options };
      const targets = options.target || options.participant || options.participants || options.targets;
      const values = targets instanceof Set ? [...targets] : Array.isArray(targets) ? targets : targets ? [targets] : [];
      return { forceFull: options.forceFull === true, refreshActivities: options.refreshActivities === true, targets: new Set(values.map((value) => typeof value === "string" ? value : participantId(value)).filter(Boolean)) };
    }
    function scheduleRetry() {
      if (retryTimer !== null) clearTimer(retryTimer);
      retryTimer = null;
      const due = [...retryState.values()].sort((a, b) => a.dueAt - b.dueAt)[0];
      if (!due || !started) return;
      retryTimer = setTimer(() => {
        retryTimer = null;
        const targets = [...retryState.entries()].filter(([, state]) => state.dueAt <= now()).map(([id]) => id);
        if (!targets.length) return scheduleRetry();
        void requestSync({ targets });
      }, Math.max(0, due.dueAt - now()));
    }
    function scheduleParticipantRetry(participant) {
      const id = participantId(participant);
      const previous = retryState.get(id), attempt = (previous == null ? void 0 : previous.attempt) || 0;
      if (attempt >= RETRY_DELAYS_MS.length) {
        retryState.delete(id);
        scheduleRetry();
        return;
      }
      retryState.set(id, { attempt: attempt + 1, dueAt: now() + RETRY_DELAYS_MS[attempt] });
      log("warn", "participant_retry_scheduled", { id, attempt: attempt + 1, delayMs: RETRY_DELAYS_MS[attempt] });
      scheduleRetry();
    }
    async function runCycle(options) {
      var _a;
      const results = [], targeted = options.targets.size > 0;
      for (const participant of participants) {
        if (targeted && !options.targets.has(participantId(participant))) continue;
        let result;
        try {
          result = await participant.poll({ forceFull: options.forceFull, refreshActivities: options.refreshActivities });
        } catch (error) {
          result = normalizeFailure(error);
        }
        const id = participantId(participant);
        results.push({ id, result });
        if (((_a = participant.shouldRetry) == null ? void 0 : _a.call(participant, result)) === true) scheduleParticipantRetry(participant);
        else retryState.delete(id);
      }
      if (!targeted) lastCycleAt = now();
      return { state: "complete", results, at: lastCycleAt };
    }
    function requestSync(options = {}) {
      const normalized = normalizeRequest(options);
      if (!started) return Promise.resolve({ state: "stopped" });
      if (playbackActive) {
        trailing = mergePending(cycleOptions, trailing, normalized);
        return Promise.resolve({ state: "deferred-playback" });
      }
      if (cyclePromise) {
        trailing = mergePending(cycleOptions, trailing, normalized);
        return cyclePromise;
      }
      cycleOptions = normalized;
      cyclePromise = runCycle(normalized).finally(() => {
        cyclePromise = null;
        cycleOptions = null;
        if (trailing && started && !playbackActive) {
          const next = trailing;
          trailing = null;
          void requestSync(next);
        }
        scheduleRetry();
      });
      return cyclePromise;
    }
    function scheduleActiveRefresh() {
      if (activeListTimer !== null) clearTimer(activeListTimer);
      activeListTimer = null;
      if (!started || !isSupportedListActivity(currentActivity())) return;
      activeListTimer = setTimer(async () => {
        activeListTimer = null;
        if (!started || !isSupportedListActivity(currentActivity())) return;
        if (isVisible()) await requestSync({ refreshActivities: true });
        scheduleActiveRefresh();
      }, activeListRefreshMs);
    }
    function onActivityChange(change) {
      const current = (change == null ? void 0 : change.current) || null, previous = (change == null ? void 0 : change.previous) || null;
      scheduleActiveRefresh();
      if (!isSupportedListActivity(current)) return;
      const entered = !isSupportedListActivity(previous) || current.component !== previous.component || current.type !== previous.type || (change == null ? void 0 : change.initial) === true;
      if (entered) void requestSync({ refreshActivities: true });
    }
    function onPlaybackEvent(event) {
      if ((event == null ? void 0 : event.type) === "player:start") playbackActive = true;
      if (!["player:destroy", "player:close", "player:external"].includes(event == null ? void 0 : event.type)) return;
      playbackActive = false;
      if (trailing) {
        const next = trailing;
        trailing = null;
        if (playbackResumeTimer !== null) clearTimer(playbackResumeTimer);
        playbackResumeTimer = setTimer(() => {
          playbackResumeTimer = null;
          if (started) void requestSync(next);
        }, 1e3);
      }
    }
    function onVisibilityChange() {
      if (isVisible() && (!lastCycleAt || now() - lastCycleAt >= activeListRefreshMs)) void requestSync({ refreshActivities: true });
      if (isVisible()) scheduleActiveRefresh();
    }
    async function stopStartedModules() {
      const errors = [];
      for (const module of startedModules.splice(0).reverse()) {
        if (typeof module.stop !== "function") continue;
        try {
          await module.stop();
          log("info", "feature_stopped", { id: module.id, provider: activeProvider.id });
        } catch (error) {
          errors.push({ id: module.id, message: (error == null ? void 0 : error.message) || "unknown" });
        }
      }
      started = false;
      return errors;
    }
    async function cleanup({ stopModules = true } = {}) {
      var _a;
      for (const timer of ["startupTimer", "activeListTimer", "retryTimer", "playbackResumeTimer"]) {
        if (timer === "startupTimer" && startupTimer !== null) clearTimer(startupTimer);
        if (timer === "activeListTimer" && activeListTimer !== null) clearTimer(activeListTimer);
        if (timer === "retryTimer" && retryTimer !== null) clearTimer(retryTimer);
        if (timer === "playbackResumeTimer" && playbackResumeTimer !== null) clearTimer(playbackResumeTimer);
      }
      startupTimer = activeListTimer = retryTimer = playbackResumeTimer = null;
      try {
        unsubscribeActivity == null ? void 0 : unsubscribeActivity();
      } catch (error) {
        log("warn", "activity_unsubscribe_failed", { message: (error == null ? void 0 : error.message) || "unknown" });
      }
      unsubscribeActivity = null;
      if (((_a = root == null ? void 0 : root.document) == null ? void 0 : _a.removeEventListener) && visibilityHandler) {
        try {
          root.document.removeEventListener("visibilitychange", visibilityHandler);
        } catch (error) {
          log("warn", "visibility_unsubscribe_failed", { message: (error == null ? void 0 : error.message) || "unknown" });
        }
      }
      visibilityHandler = null;
      try {
        unsubscribePlayback == null ? void 0 : unsubscribePlayback();
      } catch (error) {
        log("warn", "playback_unsubscribe_failed", { message: (error == null ? void 0 : error.message) || "unknown" });
      }
      unsubscribePlayback = null;
      trailing = null;
      cycleOptions = null;
      retryState.clear();
      playbackActive = false;
      if (!stopModules) {
        started = false;
        return [];
      }
      return stopStartedModules();
    }
    return Object.freeze({
      provider: activeProvider,
      requestSync,
      poll: requestSync,
      async start(context = {}) {
        if (started) return;
        if (transition) return transition;
        transition = (async () => {
          var _a;
          let currentModule = null;
          try {
            if (playback == null ? void 0 : playback.onEvent) unsubscribePlayback = playback.onEvent(onPlaybackEvent);
            for (const module of registered.values()) {
              currentModule = module;
              await module.start({ ...context, provider: activeProvider });
              startedModules.push(module);
              log("info", "feature_started", { id: module.id, provider: activeProvider.id });
            }
            started = true;
            startupTimer = setTimer(() => {
              startupTimer = null;
              if (!lastCycleAt) void requestSync({ refreshActivities: true });
            }, startupDelayMs);
            if (activity == null ? void 0 : activity.onChange) unsubscribeActivity = activity.onChange(onActivityChange);
            if ((_a = root == null ? void 0 : root.document) == null ? void 0 : _a.addEventListener) {
              visibilityHandler = onVisibilityChange;
              root.document.addEventListener("visibilitychange", visibilityHandler);
            }
          } catch (error) {
            log("error", "feature_start_failed", { id: (currentModule == null ? void 0 : currentModule.id) || "unknown", message: (error == null ? void 0 : error.message) || "unknown" });
            await cleanup();
            throw error;
          } finally {
            transition = null;
          }
        })();
        return transition;
      },
      async stop() {
        if (transition) await transition;
        if (!started && !startedModules.length) return;
        const errors = await cleanup();
        if (errors.length) {
          const error = new Error("One or more feature modules failed to stop");
          error.code = "FEATURE_STOP_FAILED";
          error.failures = errors;
          throw error;
        }
      },
      listModules() {
        return [...registered.keys()];
      },
      listParticipants() {
        return participants.map(participantId);
      },
      isStarted() {
        return started;
      },
      getStartedModules() {
        return startedModules.map((module) => module.id);
      },
      getState() {
        return { started, lastCycleAt, playbackActive, retrying: [...retryState.keys()] };
      }
    });
  }

  // src/runtime/create-runtime.js
  var DEBUG_LOG_STORAGE_KEY = "lampa_sync_debug_log_v1";
  function sanitizeDebugValue(value, key2 = "", depth = 0) {
    if (/(?:access|refresh)?_?token|authorization|client.?id|account.?id|password|cookie|secret/i.test(key2)) return "[redacted]";
    if (/(?:url|uri|src|stream|playlist)/i.test(key2)) return "[redacted]";
    if (typeof value === "string") return value.replace(/https?:\/\/[^\s"'<>]+/gi, "[redacted-url]").slice(0, 320);
    if (value === null || typeof value === "undefined" || typeof value === "number" || typeof value === "boolean") return value;
    if (depth >= 6) return Array.isArray(value) ? { type: "array", length: value.length } : { type: "object", keys: Object.keys(value).slice(0, 60) };
    if (Array.isArray(value)) return value.slice(0, 30).map((item) => sanitizeDebugValue(item, "", depth + 1));
    if (typeof value !== "object") return String(value).slice(0, 160);
    return Object.fromEntries(Object.entries(value).slice(0, 60).map(([childKey, childValue]) => [childKey, sanitizeDebugValue(childValue, childKey, depth + 1)]));
  }
  function createDebugSink(root) {
    var _a, _b, _c;
    let fs = null;
    let filePath = "";
    try {
      const nodeRequire = typeof (root == null ? void 0 : root.require) === "function" ? root.require : typeof __require === "function" ? __require : null;
      if (nodeRequire) {
        fs = nodeRequire("fs");
        const path = nodeRequire("path");
        const cwd = (_b = (_a = root == null ? void 0 : root.process) == null ? void 0 : _a.cwd) == null ? void 0 : _b.call(_a);
        if (cwd) {
          filePath = path.join(cwd, "lampa-sync-debug.jsonl");
          fs.writeFileSync(filePath, "", "utf8");
        } else fs = null;
      }
    } catch {
      fs = null;
      filePath = "";
    }
    const buffer = [];
    try {
      (_c = root == null ? void 0 : root.localStorage) == null ? void 0 : _c.setItem(DEBUG_LOG_STORAGE_KEY, "[]");
    } catch {
    }
    const sink = (entry) => {
      var _a2, _b2, _c2;
      const safeEntry = sanitizeDebugValue(entry);
      const line = JSON.stringify(safeEntry);
      if (fs && filePath) {
        try {
          fs.appendFileSync(filePath, line + "\n", "utf8");
        } catch {
        }
      }
      try {
        buffer.push(safeEntry);
        while (buffer.length > 500 || JSON.stringify(buffer).length > 75e4) buffer.shift();
        (_a2 = root == null ? void 0 : root.localStorage) == null ? void 0 : _a2.setItem(DEBUG_LOG_STORAGE_KEY, JSON.stringify(buffer));
      } catch {
      }
      const method = safeEntry.level === "error" ? "error" : safeEntry.level === "warn" ? "warn" : safeEntry.level === "debug" ? "debug" : "info";
      try {
        (_c2 = (_b2 = root == null ? void 0 : root.console) == null ? void 0 : _b2[method]) == null ? void 0 : _c2.call(_b2, "[Lampa Sync Debug]", safeEntry);
      } catch {
      }
    };
    sink.target = filePath || "localStorage";
    return sink;
  }
  function createRuntime({
    Lampa,
    root = typeof window !== "undefined" ? window : null,
    logger = null,
    requestGovernor = null,
    fetchImpl = ((_a) => (_a = root == null ? void 0 : root.fetch) == null ? void 0 : _a.bind(root))(),
    debug = false
  } = {}) {
    if (!(Lampa == null ? void 0 : Lampa.Storage)) throw new TypeError("Lampa.Storage is required");
    const debugSink = debug ? createDebugSink(root) : null;
    const runtimeLogger = logger || (debug ? createLogger({ debug: true, sink: debugSink }) : createLogger());
    if (debug) runtimeLogger.info("debug_log_ready", { target: (debugSink == null ? void 0 : debugSink.target) || "console" });
    const storage = createStorageAdapter(Lampa.Storage, (root == null ? void 0 : root.localStorage) || null);
    const governor = requestGovernor || createRequestGovernor();
    let rateLimitStatus = null;
    let settingsUI = null;
    let auth = null;
    const http = createHttpTransport({
      baseUrl: "https://api.simkl.com",
      fetchImpl,
      onRateLimit(snapshot) {
        var _a2;
        if (!(auth == null ? void 0 : auth.isConnected())) return;
        const observedAt = Number(snapshot.observedAt) || Date.now();
        const retryAfterMs = Number(snapshot.retryAfterMs);
        rateLimitStatus = {
          limit: snapshot.limit,
          remaining: snapshot.remaining,
          observedAt,
          resetAt: Number.isFinite(retryAfterMs) && retryAfterMs > 0 ? observedAt + retryAfterMs : nextSimklQuotaResetAt(observedAt)
        };
        (_a2 = settingsUI == null ? void 0 : settingsUI.updateRateLimit) == null ? void 0 : _a2.call(settingsUI);
      }
    });
    auth = createSimklAuthAdapter({ storage, http });
    const provider = createSimklProviderAdapter({ http, auth, governor });
    const account = createSimklAccountService({ auth, provider });
    const favorites = createFavoritesAdapter(Lampa);
    const activity = createLampaActivityAdapter({ Lampa });
    const cardContext = createCardContextAdapter();
    const playback = createPlaybackAdapter({ Lampa });
    const playbackNormalizer = createPlaybackNormalizer({ Lampa });
    const statusService = createStatusService(provider);
    const library = createSimklLibraryRepository({ provider, storage });
    const likesRepository = createSimklFavoritesRepository({ provider, activitiesProvider: library });
    const mediaResolver = createLampaMediaResolver({
      Lampa,
      cardContext,
      logger: runtimeLogger,
      enrichIdentityCandidates: library.enrichIdentityCandidates
    });
    const watchlist = createWatchlistService({
      provider,
      library,
      storage,
      favorites,
      cardContext,
      statusService,
      enrichCardIdentity: mediaResolver.enrichCardIdentity,
      logger: runtimeLogger
    });
    const watchlistUI = createWatchlistUI({
      Lampa,
      root,
      watchlist,
      provider,
      favorites,
      cardContext,
      logger: runtimeLogger,
      createRemovalInterceptor: (onRemove) => createFavoriteRemovalInterceptor({
        Lampa,
        favorites,
        isEnabled: () => Boolean(provider.getAccountId()),
        isInternalMutation: () => watchlist.isMutating(),
        onRemove
      })
    });
    const watchlistSync = createWatchlistSyncFeature({
      library,
      watchlist,
      favorites,
      mediaResolver,
      activity,
      storage,
      logger: runtimeLogger
    });
    const likesSync = createLikesSyncFeature({
      provider,
      repository: likesRepository,
      favorites,
      cardContext,
      mediaResolver,
      storage,
      logger: runtimeLogger,
      root
    });
    const scrobbling = createScrobblingFeature({
      Lampa,
      provider,
      library,
      storage,
      cardContext,
      playback,
      playbackNormalizer,
      logger: runtimeLogger,
      onScrobbleStop: () => syncEngine.poll({ refreshActivities: true })
    });
    const syncEngine = createSyncEngine({
      provider,
      modules: [scrobbling, watchlist, watchlistSync, likesSync, watchlistUI],
      activity,
      playback,
      root,
      logger: runtimeLogger
    });
    let started = false;
    let startupState = "not-started";
    let authRestoreState = "not-attempted";
    async function refreshAccountStatus() {
      var _a2, _b, _c, _d;
      if (!provider.isConnected()) {
        (_a2 = settingsUI == null ? void 0 : settingsUI.setAccountStatusState) == null ? void 0 : _a2.call(settingsUI, { loading: false, error: false });
        return null;
      }
      (_b = settingsUI == null ? void 0 : settingsUI.setAccountStatusState) == null ? void 0 : _b.call(settingsUI, { loading: true, error: false });
      try {
        const status = await account.refresh();
        (_c = settingsUI == null ? void 0 : settingsUI.setAccountStatusState) == null ? void 0 : _c.call(settingsUI, { loading: false, error: false });
        return status;
      } catch (error) {
        (_d = settingsUI == null ? void 0 : settingsUI.setAccountStatusState) == null ? void 0 : _d.call(settingsUI, { loading: false, error: true });
        throw error;
      }
    }
    const api = Object.freeze({
      name: "Lampa Sync",
      version: LAMPA_SYNC_VERSION,
      getState() {
        return Object.freeze({
          started,
          state: startupState,
          provider: provider.id,
          connected: provider.isConnected(),
          accountId: account.getAccountId() || null,
          accountStatus: account.getStatus(),
          rateLimitStatus: provider.isConnected() && rateLimitStatus ? { ...rateLimitStatus } : null,
          authRestoreState,
          watchlistSync: watchlistSync.getState(),
          likesSync: likesSync.getState()
        });
      },
      getCapabilities() {
        return provider.capabilities;
      },
      getSettings() {
        return Object.freeze({
          clientId: auth.getClientId(),
          rememberAuthorization: auth.rememberEnabled(),
          scrobblingEnabled: storage.get("lampa_sync_scrobble_enabled", false) === true,
          addNewShowsToWatching: storage.get("lampa_sync_auto_add_show_watching", true) !== false,
          completionPercent: Number(storage.get("lampa_sync_scrobble_completion_percent", 80))
        });
      },
      setClientId(value) {
        var _a2;
        const previous = auth.getClientId();
        const next = auth.setClientId(value);
        if (previous !== next) {
          rateLimitStatus = null;
          (_a2 = settingsUI == null ? void 0 : settingsUI.updateRateLimit) == null ? void 0 : _a2.call(settingsUI);
        }
        return next;
      },
      setRememberAuthorization(enabled) {
        return auth.setRememberEnabled(enabled);
      },
      requestDeviceCode() {
        return auth.requestDeviceCode();
      },
      pollDeviceAuthorization(device, options) {
        return auth.pollDeviceAuthorization(device, options);
      },
      cancelDeviceAuthorization() {
        auth.cancelDeviceAuthorization();
      },
      async exchangeDeviceCode(deviceCode) {
        var _a2, _b;
        rateLimitStatus = null;
        (_a2 = settingsUI == null ? void 0 : settingsUI.updateRateLimit) == null ? void 0 : _a2.call(settingsUI);
        await auth.exchangeDeviceCode(deviceCode);
        await refreshAccountStatus();
        (_b = settingsUI == null ? void 0 : settingsUI.updateAccount) == null ? void 0 : _b.call(settingsUI);
        void syncEngine.poll({ refreshActivities: true });
        return api.getState();
      },
      refreshAccountStatus,
      runInitialWatchLaterSync(options = {}) {
        return watchlistSync.runInitialSync(options);
      },
      retryWatchlistSync() {
        return syncEngine.poll({ target: "watchlist-sync", forceFull: true, refreshActivities: true });
      },
      disconnect() {
        var _a2;
        auth.disconnect();
        rateLimitStatus = null;
        (_a2 = settingsUI == null ? void 0 : settingsUI.updateRateLimit) == null ? void 0 : _a2.call(settingsUI);
        return api.getState();
      }
    });
    settingsUI = createSettingsUI({
      Lampa,
      root,
      storage,
      getRuntime: () => api,
      logger: runtimeLogger
    });
    async function start() {
      var _a2, _b, _c, _d;
      if (started) return api.getState();
      startupState = "registering-settings";
      try {
        settingsUI == null ? void 0 : settingsUI.start();
      } catch (error) {
        runtimeLogger.error("settings_registration_failed", {
          message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
        });
        try {
          (_b = (_a2 = Lampa.Noty) == null ? void 0 : _a2.show) == null ? void 0 : _b.call(_a2, "Lampa Sync: settings registration failed.");
        } catch {
        }
      }
      startupState = "restoring-auth";
      startupState = "restoring-auth";
      try {
        const restored = await auth.restore();
        authRestoreState = restored.state;
        if (provider.isConnected()) {
          try {
            await refreshAccountStatus();
          } catch (accountError) {
            runtimeLogger.warn("account_status_refresh_failed", {
              status: Number(accountError == null ? void 0 : accountError.status) || 0,
              code: String((accountError == null ? void 0 : accountError.apiCode) || (accountError == null ? void 0 : accountError.code) || ""),
              message: String((accountError == null ? void 0 : accountError.message) || "unknown").slice(0, 180)
            });
          }
        }
      } catch (error) {
        authRestoreState = "restore-failed";
        (_c = settingsUI == null ? void 0 : settingsUI.setAccountStatusState) == null ? void 0 : _c.call(settingsUI, { loading: false, error: provider.isConnected() });
        runtimeLogger.warn("auth_restore_failed", {
          status: Number(error == null ? void 0 : error.status) || 0,
          code: String((error == null ? void 0 : error.apiCode) || (error == null ? void 0 : error.code) || ""),
          message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
        });
      }
      (_d = settingsUI == null ? void 0 : settingsUI.updateAccount) == null ? void 0 : _d.call(settingsUI);
      await syncEngine.start({
        Lampa,
        storage,
        favorites,
        cardContext,
        statusService,
        logger: runtimeLogger
      });
      started = true;
      startupState = "ready";
      runtimeLogger.info("runtime_started", {
        version: LAMPA_SYNC_VERSION,
        provider: provider.id,
        connected: provider.isConnected(),
        authRestoreState
      });
      return api.getState();
    }
    async function stop() {
      let stopError = null;
      try {
        await syncEngine.stop();
        settingsUI == null ? void 0 : settingsUI.stop();
      } catch (error) {
        stopError = error;
        runtimeLogger.error("runtime_stop_failed", {
          code: String((error == null ? void 0 : error.code) || ""),
          message: String((error == null ? void 0 : error.message) || "unknown").slice(0, 180)
        });
      } finally {
        started = false;
        startupState = "stopped";
        runtimeLogger.info("runtime_stopped", { version: LAMPA_SYNC_VERSION });
      }
      if (stopError) throw stopError;
    }
    return Object.freeze({
      api,
      start,
      stop,
      provider,
      auth,
      storage,
      governor,
      favorites,
      cardContext,
      statusService,
      library,
      watchlist,
      watchlistUI,
      settingsUI,
      watchlistSync,
      likesSync,
      playback,
      playbackNormalizer,
      scrobbling,
      syncEngine
    });
  }

  // src/lampa/plugin-registration.js
  var INSTALL_HOST = "twoulted5-netizen.github.io";
  var INSTALL_NAMES = /* @__PURE__ */ new Map([
    ["/lampa-sync/lampa-sync.js", "Lampa Sync"],
    ["/lampa-sync/lampa-sync-test.js", "Lampa Sync Test"]
  ]);
  function installedPluginName(value) {
    try {
      const url = new URL(String(value || ""));
      if (url.hostname.toLowerCase() !== INSTALL_HOST) return null;
      return INSTALL_NAMES.get(url.pathname.toLowerCase()) || null;
    } catch {
      return null;
    }
  }
  function setInstalledPluginName(Lampa) {
    var _a, _b, _c, _d;
    const pluginsApi = Lampa == null ? void 0 : Lampa.Plugins;
    let installed = null;
    let usePluginsApi = false;
    if (typeof (pluginsApi == null ? void 0 : pluginsApi.get) === "function") {
      installed = pluginsApi.get();
      usePluginsApi = Array.isArray(installed);
    }
    if (!Array.isArray(installed)) {
      installed = (_b = (_a = Lampa == null ? void 0 : Lampa.Storage) == null ? void 0 : _a.get) == null ? void 0 : _b.call(_a, "plugins", []);
      usePluginsApi = false;
    }
    if (!Array.isArray(installed)) return { matched: false, changed: false };
    let matched = false;
    let changed = false;
    for (const item of installed) {
      if (!item || typeof item !== "object") continue;
      const name = installedPluginName(item.url || item.link);
      if (!name) continue;
      matched = true;
      if (item.name !== name) {
        item.name = name;
        changed = true;
      }
    }
    if (changed) {
      if (usePluginsApi && typeof (pluginsApi == null ? void 0 : pluginsApi.save) === "function") pluginsApi.save();
      else (_d = (_c = Lampa == null ? void 0 : Lampa.Storage) == null ? void 0 : _c.set) == null ? void 0 : _d.call(_c, "plugins", installed);
    }
    return { matched, changed };
  }

  // src/index.js
  var DEBUG_BUILD = false;
  (function bootstrapLampaSync(root) {
    var _a;
    if (!root || !root.Lampa) return;
    if (root.__lampaSyncInstance === true || root.__lampaSyncInstance === "starting") return;
    function launch() {
      var _a2, _b;
      const Lampa = root.Lampa;
      if (!(Lampa == null ? void 0 : Lampa.Storage) || root.__lampaSyncInstance === true || root.__lampaSyncInstance === "starting") return;
      root.__lampaSyncInstance = "starting";
      try {
        setInstalledPluginName(Lampa);
        const runtime = createRuntime({ Lampa, root, debug: DEBUG_BUILD });
        root.__lampaSync = runtime.api;
        runtime.start().then((state) => {
          var _a3, _b2;
          if (state.state === "migration-blocked") {
            root.__lampaSyncInstance = false;
            (_b2 = (_a3 = root.console) == null ? void 0 : _a3.error) == null ? void 0 : _b2.call(_a3, "[Lampa Sync] Startup blocked by local storage migration validation", state.migration);
            return;
          }
          root.__lampaSyncInstance = true;
        }).catch((error) => {
          var _a3, _b2;
          root.__lampaSyncInstance = false;
          (_b2 = (_a3 = root.console) == null ? void 0 : _a3.error) == null ? void 0 : _b2.call(_a3, "[Lampa Sync] Runtime startup failed", {
            message: (error == null ? void 0 : error.message) || "unknown"
          });
        });
      } catch (error) {
        root.__lampaSyncInstance = false;
        (_b = (_a2 = root.console) == null ? void 0 : _a2.error) == null ? void 0 : _b.call(_a2, "[Lampa Sync] Runtime initialization failed", {
          message: (error == null ? void 0 : error.message) || "unknown"
        });
      }
    }
    if (root.appready) {
      root.setTimeout(launch, 750);
      return;
    }
    if (typeof ((_a = root.Lampa.Listener) == null ? void 0 : _a.follow) === "function") {
      root.Lampa.Listener.follow("app", (event) => {
        if ((event == null ? void 0 : event.type) === "ready") root.setTimeout(launch, 750);
      });
    }
  })(typeof window !== "undefined" ? window : null);
})();
